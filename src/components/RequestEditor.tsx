import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Collection, Environment, KeyValueEntry, RequestDefinition, VariableEntry } from '../contracts/index.js';
import { Badge, Button, StatusState } from '../ui/index.js';
import { AlertTriangle, Code2, Folder, GitCompare, Play, Plus, Save, Share2, Square, Trash2, X } from 'lucide-react';
import { ApiClientError, postpeckerApi, safeUuid, validateRequestTarget } from '../api/client.js';
import { cancelAllRequestRuns, cancelRequestRun, executeRequestRun } from '../api/runner.js';
import { useAppStore } from '../store/useAppStore.js';
import { CollectionEditor } from './CollectionModal.js';
import { uiConfirm, uiPrompt } from './DialogModal.js';
import { MultiEnvModal } from './MultiEnvModal.js';
import { buildVariableSuggestions } from './VariableInput.js';
import { parseCurlCommand } from '../api/curl.js';

const STANDARD_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const COMMON_HEADER_KEYS = [
  'Accept',
  'Accept-Encoding',
  'Accept-Language',
  'Authorization',
  'Cache-Control',
  'Connection',
  'Content-Type',
  'Cookie',
  'If-Match',
  'If-None-Match',
  'Origin',
  'Pragma',
  'Referer',
  'User-Agent',
  'X-API-Key',
  'X-Correlation-ID',
  'X-Request-Id',
  'X-Requested-With',
];

const HEADER_VALUE_PRESETS: Record<string, string[]> = {
  'content-type': [
    'application/json',
    'application/x-www-form-urlencoded',
    'multipart/form-data',
    'text/plain',
    'text/html',
    'application/xml',
    'application/octet-stream',
  ],
  accept: ['application/json', '*/*', 'text/plain', 'text/html', 'application/xml'],
  'cache-control': ['no-cache', 'no-store', 'max-age=0', 'must-revalidate'],
  'accept-encoding': ['gzip, deflate, br', 'gzip, deflate', 'identity'],
  connection: ['keep-alive', 'close'],
  authorization: ['Bearer {{token}}', 'Basic '],
  'x-requested-with': ['XMLHttpRequest'],
};

const QUICK_HEADER_PRESETS: Array<{ label: string; key: string; value: string }> = [
  { label: 'Content-Type: application/json', key: 'Content-Type', value: 'application/json' },
  { label: 'Accept: application/json', key: 'Accept', value: 'application/json' },
  { label: 'Authorization: Bearer {{token}}', key: 'Authorization', value: 'Bearer {{token}}' },
  { label: 'X-API-Key: {{apiKey}}', key: 'X-API-Key', value: '{{apiKey}}' },
  { label: 'Cache-Control: no-cache', key: 'Cache-Control', value: 'no-cache' },
  { label: 'Content-Type: application/x-www-form-urlencoded', key: 'Content-Type', value: 'application/x-www-form-urlencoded' },
  { label: 'User-Agent: SilkKite/1.0', key: 'User-Agent', value: 'SilkKite/1.0' },
];

export function extractPathVariables(urlTemplate: string): string[] {
  const withoutQuery = urlTemplate.split('?')[0] ?? '';
  const withoutOrigin = withoutQuery.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/]+/, '');
  const matches = withoutOrigin.matchAll(/\/:([a-zA-Z_][a-zA-Z0-9_]*)/g);
  const seen = new Set<string>();
  for (const m of matches) {
    if (m[1]) seen.add(m[1]);
  }
  return Array.from(seen);
}

export function applyPathVariables(urlTemplate: string, values: Record<string, string>): string {
  const [base, ...queryParts] = urlTemplate.split('?');
  const replaced = (base ?? '').replace(/\/:([a-zA-Z_][a-zA-Z0-9_]*)/g, (full, name: string) => {
    const val = values[name];
    return val !== undefined && val !== '' ? `/${encodeURIComponent(val)}` : full;
  });
  return queryParts.length > 0 ? `${replaced}?${queryParts.join('?')}` : replaced;
}

export type SnippetLanguage = 'curl' | 'fetch' | 'axios' | 'python' | 'go' | 'ruby';

export function generateCodeSnippet(
  lang: SnippetLanguage,
  req: RequestDefinition,
  resolvedUrl: string,
  options?: { envVars?: VariableEntry[]; colVars?: VariableEntry[]; includeSecrets?: boolean },
): string {
  const includeSecrets = options?.includeSecrets ?? false;
  const varMap = new Map<string, VariableEntry>();
  for (const v of options?.colVars ?? []) if (v.enabled) varMap.set(v.key, v);
  for (const v of options?.envVars ?? []) if (v.enabled) varMap.set(v.key, v);

  const sub = (text: string): string =>
    text.replace(/\{\{\s*(\$?[a-zA-Z0-9_.-]+)\s*\}\}/g, (full, k: string) => {
      const entry = varMap.get(k);
      if (!entry) return full;
      return entry.isSecret && !includeSecrets ? '••••••' : entry.value;
    });

  // Append enabled queryParams + apiKey-in-query
  const extraQuery = req.queryParams
    .filter((q) => q.enabled && q.key.trim())
    .map((q) => `${encodeURIComponent(sub(q.key))}=${encodeURIComponent(sub(q.value))}`);
  if (req.auth.type === 'apikey' && req.auth.in === 'query' && req.auth.key) {
    const val = includeSecrets ? sub(req.auth.value) : '••••••';
    extraQuery.push(`${encodeURIComponent(sub(req.auth.key))}=${encodeURIComponent(val)}`);
  }
  const finalUrl =
    extraQuery.length > 0
      ? `${resolvedUrl}${resolvedUrl.includes('?') ? '&' : '?'}${extraQuery.join('&')}`
      : resolvedUrl;

  const headers = req.headers
    .filter((h) => h.enabled && h.key.trim())
    .map((h) => ({ key: sub(h.key), value: sub(h.value) }));

  if (!headers.some((h) => h.key.toLowerCase() === 'authorization')) {
    if (req.auth.type === 'bearer' && req.auth.token) {
      headers.push({
        key: 'Authorization',
        value: `Bearer ${includeSecrets ? sub(req.auth.token) : '••••••'}`,
      });
    } else if (req.auth.type === 'basic' && req.auth.username) {
      const creds = includeSecrets
        ? btoa(`${sub(req.auth.username)}:${sub(req.auth.password)}`)
        : '••••••';
      headers.push({ key: 'Authorization', value: `Basic ${creds}` });
    } else if (req.auth.type === 'apikey' && req.auth.in === 'header' && req.auth.key) {
      headers.push({
        key: sub(req.auth.key),
        value: includeSecrets ? sub(req.auth.value) : '••••••',
      });
    }
  }

  let bodyStr = '';
  let hasBody = false;
  let unsupportedNote = '';
  if (req.body.mode === 'raw' && req.body.raw.trim() !== '') {
    bodyStr = sub(req.body.raw);
    hasBody = true;
  } else if (req.body.mode === 'graphql' && req.body.query.trim() !== '') {
    let varsObj: unknown = {};
    try {
      varsObj = req.body.variables.trim() ? JSON.parse(sub(req.body.variables)) : {};
    } catch {
      varsObj = {};
    }
    bodyStr = JSON.stringify({ query: sub(req.body.query), variables: varsObj });
    hasBody = true;
    if (!headers.some((h) => h.key.toLowerCase() === 'content-type')) {
      headers.push({ key: 'Content-Type', value: 'application/json' });
    }
  } else if (req.body.mode === 'urlencoded') {
    const pairs = req.body.entries
      .filter((e) => e.enabled && e.key.trim())
      .map((e) => `${encodeURIComponent(sub(e.key))}=${encodeURIComponent(sub(e.value))}`);
    bodyStr = pairs.join('&');
    hasBody = pairs.length > 0;
    if (hasBody && !headers.some((h) => h.key.toLowerCase() === 'content-type')) {
      headers.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' });
    }
  } else if (req.body.mode === 'multipart') {
    unsupportedNote = 'Multipart fields represented as form entries';
  } else if (req.body.mode === 'binary') {
    unsupportedNote = `Binary file (${req.body.fileName || 'upload'}) must be attached at runtime`;
  }

  const escDouble = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const escSingle = (s: string) => s.replace(/'/g, "'\\''");

  if (lang === 'curl') {
    const parts = [`curl -X ${req.method} "${escDouble(finalUrl)}"`];
    for (const h of headers) parts.push(`  -H "${escDouble(h.key)}: ${escDouble(h.value)}"`);
    if (req.body.mode === 'multipart') {
      for (const e of req.body.entries.filter((x) => x.enabled && x.key.trim())) {
        parts.push(
          e.fieldType === 'file'
            ? `  -F "${escDouble(sub(e.key))}=@${escDouble(e.fileName || 'file.bin')}"`
            : `  -F "${escDouble(sub(e.key))}=${escDouble(sub(e.value))}"`,
        );
      }
    } else if (hasBody) {
      parts.push(`  -d '${escSingle(bodyStr)}'`);
    } else if (unsupportedNote) {
      parts.unshift(`# Note: ${unsupportedNote}`);
    }
    return parts.join(' \\\n');
  }

  if (lang === 'fetch') {
    const headerObj = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    const opts: Record<string, unknown> = { method: req.method };
    if (Object.keys(headerObj).length > 0) opts.headers = headerObj;
    if (hasBody) opts.body = bodyStr;
    const prefix = unsupportedNote ? `// Note: ${unsupportedNote}\n` : '';
    return `${prefix}const response = await fetch(${JSON.stringify(finalUrl)}, ${JSON.stringify(opts, null, 2)});\nconst data = await response.text();\nconsole.log(response.status, data);`;
  }

  if (lang === 'axios') {
    const headerObj = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    const prefix = unsupportedNote ? `// Note: ${unsupportedNote}\n` : '';
    return `${prefix}import axios from "axios";\n\nconst { data, status } = await axios({\n  method: ${JSON.stringify(req.method)},\n  url: ${JSON.stringify(finalUrl)},${Object.keys(headerObj).length ? `\n  headers: ${JSON.stringify(headerObj, null, 2)},` : ''}${hasBody ? `\n  data: ${JSON.stringify(bodyStr)},` : ''}\n});\nconsole.log(status, data);`;
  }

  if (lang === 'go') {
    const headerLines = headers
      .map((h) => `\treq.Header.Set(${JSON.stringify(h.key)}, ${JSON.stringify(h.value)})`)
      .join('\n');
    const bodyArg = hasBody ? `strings.NewReader(${JSON.stringify(bodyStr)})` : 'nil';
    const imports = hasBody ? `"fmt"\n\t"io"\n\t"net/http"\n\t"strings"` : `"fmt"\n\t"io"\n\t"net/http"`;
    const prefix = unsupportedNote ? `// Note: ${unsupportedNote}\n` : '';
    return `${prefix}package main\n\nimport (\n\t${imports}\n)\n\nfunc main() {\n\treq, _ := http.NewRequest(${JSON.stringify(req.method)}, ${JSON.stringify(finalUrl)}, ${bodyArg})\n${headerLines ? `${headerLines}\n` : ''}\tresp, err := http.DefaultClient.Do(req)\n\tif err != nil { panic(err) }\n\tdefer resp.Body.Close()\n\tbody, _ := io.ReadAll(resp.Body)\n\tfmt.Println(resp.StatusCode, string(body))\n}`;
  }

  if (lang === 'ruby') {
    const headerLines = headers
      .map((h) => `req[${JSON.stringify(h.key)}] = ${JSON.stringify(h.value)}`)
      .join('\n');
    const prefix = unsupportedNote ? `# Note: ${unsupportedNote}\n` : '';
    return `${prefix}require "net/http"\nrequire "uri"\n\nuri = URI.parse(${JSON.stringify(finalUrl)})\nreq = Net::HTTP::${req.method.charAt(0) + req.method.slice(1).toLowerCase()}.new(uri.request_uri)\n${headerLines ? `${headerLines}\n` : ''}${hasBody ? `req.body = ${JSON.stringify(bodyStr)}\n` : ''}res = Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == "https") { |http| http.request(req) }\nputs "#{res.code} #{res.body}"`;
  }

  const pyHeaders = Object.fromEntries(headers.map((h) => [h.key, h.value]));
  const prefix = unsupportedNote ? `# Note: ${unsupportedNote}\n` : '';
  return `${prefix}import requests\n\nresponse = requests.request(\n    ${JSON.stringify(req.method)},\n    ${JSON.stringify(finalUrl)},${Object.keys(pyHeaders).length ? `\n    headers=${JSON.stringify(pyHeaders)},` : ''}${hasBody ? `\n    data=${JSON.stringify(bodyStr)},` : ''}\n)\nprint(response.status_code, response.text)`;
}

export function beautifyJson(raw: string): string {
  return JSON.stringify(JSON.parse(raw), null, 2);
}

export function resolveUrlPreview(
  urlTemplate: string,
  envVars: VariableEntry[],
  colVars: VariableEntry[],
  pathVars: Record<string, string> = {},
): { resolvedUrl: string; unresolved: string[]; usedUrlVars: Array<{ key: string; value: string | null; scope: string; isSecret: boolean }> } {
  const envMap = new Map(envVars.filter((v) => v.enabled).map((v) => [v.key, v]));
  const colMap = new Map(colVars.filter((v) => v.enabled).map((v) => [v.key, v]));
  const unresolved: string[] = [];
  const usedMap = new Map<string, { key: string; value: string | null; scope: string; isSecret: boolean }>();

  const withVars = urlTemplate.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, rawKey: string) => {
    const key = rawKey.trim();
    const envEntry = envMap.get(key);
    const colEntry = colMap.get(key);
    const entry = envEntry ?? colEntry;
    const scope = envEntry ? 'Environment' : colEntry ? 'Collection' : 'Unresolved';
    if (!usedMap.has(key)) {
      usedMap.set(key, {
        key,
        value: entry ? entry.value : null,
        scope,
        isSecret: Boolean(entry?.isSecret),
      });
    }
    if (!entry) {
      if (!unresolved.includes(key)) unresolved.push(key);
      return full;
    }
    return entry.isSecret ? '••••••' : entry.value;
  });

  const resolvedUrl = applyPathVariables(withVars, pathVars);
  return { resolvedUrl, unresolved, usedUrlVars: Array.from(usedMap.values()) };
}

const TEMPLATE_VAR_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function extractTemplateVariables(req: RequestDefinition): string[] {
  const found = new Set<string>();
  const scan = (text: string | undefined) => {
    if (!text) return;
    for (const m of text.matchAll(TEMPLATE_VAR_RE)) {
      const key = m[1]?.trim();
      if (key && !key.startsWith('$')) found.add(key);
    }
  };
  scan(req.urlTemplate);
  for (const q of req.queryParams) {
    scan(q.key);
    scan(q.value);
  }
  for (const h of req.headers) {
    scan(h.key);
    scan(h.value);
  }
  for (const v of Object.values(req.auth)) {
    if (typeof v === 'string') scan(v);
  }
  if (req.body.mode === 'raw') scan(req.body.raw);
  else if (req.body.mode === 'urlencoded') {
    for (const e of req.body.entries) {
      scan(e.key);
      scan(e.value);
    }
  } else if (req.body.mode === 'multipart') {
    for (const e of req.body.entries) {
      scan(e.key);
      if (e.fieldType === 'text') scan(e.value);
    }
  } else if (req.body.mode === 'graphql') {
    scan(req.body.query);
    scan(req.body.variables);
  }
  return Array.from(found);
}
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) {
    return Promise.reject(
      new Error(`File "${file.name}" (${file.size} bytes) exceeds the 5 MB upload limit.`),
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read file "${file.name}"`));
    reader.readAsDataURL(file);
  });
}

interface RequestEditorProps {
  environments: Environment[];
  collections?: Collection[];
  requests?: RequestDefinition[];
}

export function RequestEditor({ environments, collections = [], requests = [] }: RequestEditorProps) {
  const queryClient = useQueryClient();
  const {
    openTabs,
    activeTabId,
    setActiveTabId,
    openRequestTab,
    closeTab,
    openCollectionTabs,
    activeCollectionTabId,
    setActiveCollectionTabId,
    closeCollectionTab,
    closeAllTabs,
    closeOtherTabs,
    updateActiveDraft,
    markTabSaved,
    activeEnvironmentId,
    setActiveEnvironmentId,
    executionMode,
    activeWorkspaceId,
    isSendingByRequestId,
    setActiveConflict,
    setCookieModalOpen,
    presenceMembers,
  } = useAppStore();

  const [panel, setPanel] = useState<'docs' | 'params' | 'headers' | 'auth' | 'body' | 'scripts' | 'streams' | 'settings'>('params');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [pathVarsByRequestId, setPathVarsByRequestId] = useState<Record<string, Record<string, string>>>({});
  const [wsMessage, setWsMessage] = useState('{"ping":true}');
  const [streamBusy, setStreamBusy] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamResult, setStreamResult] = useState<string | null>(null);
  const [hoveredVar, setHoveredVar] = useState<string | null>(null);
  const [pinnedVar, setPinnedVar] = useState<string | null>(null);
  const [hoverVarDraft, setHoverVarDraft] = useState('');
  const [hoverVarSaving, setHoverVarSaving] = useState(false);
  const [urlHovered, setUrlHovered] = useState(false);
  const [bulkEditKv, setBulkEditKv] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [multiEnvOpen, setMultiEnvOpen] = useState(false);
  const [dynVarOpen, setDynVarOpen] = useState(false);
  const [visualTests, setVisualTests] = useState<
    Array<{ id: string; kind: 'status' | 'latency' | 'header' | 'jsonPath'; target: string; expected: string; enabled: boolean }>
  >([{ id: 'vt-1', kind: 'status', target: '', expected: '200', enabled: true }]);
  const [codeLang, setCodeLang] = useState<SnippetLanguage>('curl');
  const [snippetIncludeSecrets, setSnippetIncludeSecrets] = useState(false);
  const [protoInput, setProtoInput] = useState('syntax = "proto3";\nservice Greeter {\n  rpc SayHello (HelloRequest) returns (HelloReply);\n}\nmessage HelloRequest {\n  string name = 1;\n}');
  const [protoResult, setProtoResult] = useState<string | null>(null);
  const [grpcService, setGrpcService] = useState('Greeter');
  const [grpcMethod, setGrpcMethod] = useState('SayHello');
  const [grpcPayload, setGrpcPayload] = useState('{"name":"world"}');
  const [gqlSchemaFields, setGqlSchemaFields] = useState<string[]>([]);
  const [gqlIntrospecting, setGqlIntrospecting] = useState(false);
  const wsLiveRef = useRef<WebSocket | null>(null);
  const urlOverlayRef = useRef<HTMLDivElement | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsLiveLog, setWsLiveLog] = useState<string[]>([]);
  const [wsLiveInput, setWsLiveInput] = useState('{"hello":"server"}');
  const [tabContextMenu, setTabContextMenu] = useState<{
    x: number;
    y: number;
    target?: { kind: 'request' | 'collection'; id: string };
  } | null>(null);
  const [bodyDraftsByRequestId, setBodyDraftsByRequestId] = useState<
    Record<string, Partial<Record<RequestDefinition['body']['mode'], RequestDefinition['body']>>>
  >({});

  useEffect(() => {
    if (!tabContextMenu) return;
    const closeMenu = () => setTabContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabContextMenu(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [tabContextMenu]);

  useEffect(() => {
    return () => {
      cancelAllRequestRuns();
    };
  }, [activeWorkspaceId]);

  const activeTab = openTabs.find((t) => t.id === activeTabId) ?? null;
  const activeEnv = environments.find((e) => e.id === activeEnvironmentId) ?? null;

  const commentsQuery = useQuery({
    queryKey: ['comments', activeTabId],
    queryFn: () => postpeckerApi.listComments(activeTabId!),
    enabled: panel === 'docs' && Boolean(activeTabId),
  });

  const revisionsQuery = useQuery({
    queryKey: ['revisions', activeTabId],
    queryFn: () => postpeckerApi.listRevisions(activeTabId!),
    enabled: panel === 'docs' && Boolean(activeTabId),
  });

  const addCommentMutation = useMutation({
    mutationFn: (body: string) => postpeckerApi.addComment(activeTabId!, body),
    onSuccess: () => {
      setCommentInput('');
      queryClient.invalidateQueries({ queryKey: ['comments', activeTabId] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: (tab: NonNullable<typeof activeTab>) =>
      postpeckerApi.updateRequest(tab.draft.id, {
        ...tab.draft,
        expectedVersion: tab.savedVersion,
      }),
    onSuccess: (saved) => {
      setSaveError(null);
      markTabSaved(saved);
      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
    },
    onError: (err, tab) => {
      if (
        err instanceof ApiClientError &&
        err.status === 409 &&
        err.apiError?.serverState
      ) {
        setActiveConflict({
          localDraft: tab.draft,
          serverState: err.apiError.serverState as RequestDefinition,
          serverRevision: err.apiError.serverRevision ?? tab.savedVersion,
        });
        return;
      }
      setSaveError(err instanceof Error ? err.message : 'Failed to save request');
    },
  });

  const handleSend = async () => {
    if (!activeTab) return;
    const activeCol = collections.find((c) => c.id === activeTab.draft.collectionId);
    const pathValues = pathVarsByRequestId[activeTab.draft.id] ?? {};
    const effectiveRequest: RequestDefinition = {
      ...activeTab.draft,
      urlTemplate: applyPathVariables(activeTab.draft.urlTemplate, pathValues),
    };
    await executeRequestRun({
      request: effectiveRequest,
      executionMode,
      environmentId: activeEnv?.id,
      environmentVariables: activeEnv?.variables ?? [],
      collectionVariables: activeCol?.variables ?? [],
      onComplete: () => {
        queryClient.invalidateQueries({ queryKey: ['history', activeWorkspaceId] });
        queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
        queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
      },
    });
  };

  const activeCollectionTab = activeCollectionTabId
    ? collections.find((c) => c.id === activeCollectionTabId) ?? null
    : null;

  const quickNewRequest = async () => {
    let targetColId = collections[0]?.id;
    if (!targetColId) {
      const col = await postpeckerApi.createCollection({ workspaceId: activeWorkspaceId, name: 'Scratchpad' });
      targetColId = col.id;
    }
    const created = await postpeckerApi.createRequest({
      workspaceId: activeWorkspaceId,
      collectionId: targetColId,
      folderId: null,
      name: 'New Request',
      method: 'GET',
      urlTemplate: 'http://127.0.0.1:4000/api/v1/health/live',
    });
    queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
    openRequestTab(created);
  };

  const handleCloseAllTabs = async () => {
    const dirtyTabs = openTabs.filter((t) => t.dirty);
    if (
      dirtyTabs.length > 0 &&
      !(await uiConfirm(`Discard unsaved changes in ${dirtyTabs.length} tab(s) and close all tabs?`, {
        title: 'Close All Tabs',
        confirmLabel: 'Close All',
        danger: true,
      }))
    ) {
      return;
    }
    closeAllTabs();
  };

  const renderWorkspaceTabBar = () => (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        setTabContextMenu({ x: e.clientX, y: e.clientY });
      }}
      className="relative flex items-center justify-between gap-2 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 pt-1"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {openCollectionTabs.map((colId) => {
          const col = collections.find((c) => c.id === colId);
          if (!col) return null;
          const isActiveCol = activeCollectionTab?.id === col.id;
          return (
            <div
              key={`col-${col.id}`}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setTabContextMenu({ x: e.clientX, y: e.clientY, target: { kind: 'collection', id: col.id } });
              }}
              className={`flex items-center gap-1.5 rounded-t border border-b-0 px-3 py-1.5 text-xs ${
                isActiveCol
                  ? 'border-[var(--pp-border)] bg-[var(--pp-bg)] font-semibold text-[var(--pp-text)]'
                  : 'border-transparent text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveCollectionTabId(col.id)}
                className="flex max-w-44 items-center gap-1.5 truncate"
              >
                <Folder className="h-3 w-3 shrink-0 text-[var(--sk-brand)]" />
                <span className="truncate">{col.name}</span>
              </button>
              <button
                type="button"
                aria-label={`Close collection tab ${col.name}`}
                onClick={() => closeCollectionTab(col.id)}
                className="text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
              >
                ×
              </button>
            </div>
          );
        })}
        {openTabs.map((tab) => (
          <div
            key={tab.id}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setTabContextMenu({ x: e.clientX, y: e.clientY, target: { kind: 'request', id: tab.id } });
            }}
            className={`flex items-center gap-1.5 rounded-t border border-b-0 px-3 py-1.5 text-xs ${
              !activeCollectionTab && tab.id === activeTab?.id
                ? 'border-[var(--pp-border)] bg-[var(--pp-bg)] font-semibold text-[var(--pp-text)]'
                : 'border-transparent text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
            }`}
          >
            <button type="button" onClick={() => setActiveTabId(tab.id)} className="max-w-44 truncate">
              {tab.draft.method} {tab.draft.name}
              {tab.dirty ? ' •' : ''}
            </button>
            <button
              type="button"
              aria-label={`Close tab ${tab.draft.name}`}
              onClick={async () => {
                if (
                  tab.dirty &&
                  !(await uiConfirm(`Discard unsaved changes to "${tab.draft.name}"?`, {
                    title: 'Unsaved Changes',
                    confirmLabel: 'Discard Changes',
                    danger: true,
                  }))
                ) {
                  return;
                }
                closeTab(tab.id);
              }}
              className="text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          title="New request tab"
          onClick={() => void quickNewRequest()}
          className="rounded p-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <select
        aria-label="Environment selector"
        value={activeEnvironmentId ?? ''}
        onChange={(e) => setActiveEnvironmentId(e.target.value || null)}
        className="mb-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-xs text-[var(--pp-text)]"
      >
        <option value="">No environment</option>
        {environments.map((env) => (
          <option key={env.id} value={env.id}>
            {env.name}
          </option>
        ))}
      </select>
      {tabContextMenu ? (
        <div
          role="menu"
          aria-label="Tab actions"
          style={{ left: tabContextMenu.x, top: tabContextMenu.y }}
          className="fixed z-50 min-w-40 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] py-1 text-xs shadow-xl"
        >
          {tabContextMenu.target ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const t = tabContextMenu.target!;
                setTabContextMenu(null);
                if (t.kind === 'collection') closeCollectionTab(t.id);
                else closeTab(t.id);
              }}
              className="block w-full px-3 py-1.5 text-left text-[var(--pp-text)] hover:bg-[var(--pp-surface-elevated)]"
            >
              Close Tab
            </button>
          ) : null}
          {tabContextMenu.target && openTabs.length + openCollectionTabs.length > 1 ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const t = tabContextMenu.target!;
                setTabContextMenu(null);
                closeOtherTabs(t);
              }}
              className="block w-full px-3 py-1.5 text-left text-[var(--pp-text)] hover:bg-[var(--pp-surface-elevated)]"
            >
              Close Other Tabs
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTabContextMenu(null);
              void handleCloseAllTabs();
            }}
            className="block w-full px-3 py-1.5 text-left text-[var(--pp-danger)] hover:bg-[var(--pp-surface-elevated)]"
          >
            Close All Tabs
          </button>
        </div>
      ) : null}
    </div>
  );

  if (activeCollectionTab) {
    return (
      <section aria-label="Collection editor" className="flex min-h-0 min-w-0 flex-1 flex-col">
        {renderWorkspaceTabBar()}
        <CollectionEditor
          embedded
          collection={activeCollectionTab}
          collections={collections}
          requests={requests}
          onClose={() => closeCollectionTab(activeCollectionTab.id)}
        />
      </section>
    );
  }

  if (!activeTab) {
    return (
      <div className="flex flex-1 flex-col">
        {openCollectionTabs.length > 0 || openTabs.length > 0 ? renderWorkspaceTabBar() : null}
        <div className="flex flex-1 items-center justify-center p-8">
          <StatusState
            kind="empty"
            title="No request selected"
            description="Select a request or collection from the sidebar, or create a new collection/request to start testing."
          />
        </div>
      </div>
    );
  }

  const req = activeTab.draft;
  const isSending = Boolean(isSendingByRequestId[req.id]);
  const targetValidationError = validateRequestTarget(req.method, req.urlTemplate);
  const collectionName = collections.find((c) => c.id === req.collectionId)?.name ?? 'Collection';

  const updateKVList = (
    field: 'queryParams' | 'headers',
    idx: number,
    patch: Partial<KeyValueEntry>,
  ) => {
    updateActiveDraft((prev) => ({
      ...prev,
      [field]: prev[field].map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  return (
    <section aria-label="Request editor" className="flex min-w-0 flex-1 flex-col">
      {renderWorkspaceTabBar()}

      <div className="flex items-center justify-between border-b border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-1.5 text-xs">
        <div className="truncate text-[var(--pp-text-muted)]">
          <span>{collectionName}</span>
          <span className="mx-1.5">/</span>
          <span className="font-semibold text-[var(--pp-text)]">{req.name}</span>
        </div>
        <div className="flex items-center gap-2">
          {shareNote ? <span className="text-[11px] text-emerald-500">{shareNote}</span> : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setCookieModalOpen(true)}
            title="Manage domain cookies"
          >
            Cookies
          </Button>
          <div className="relative">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDynVarOpen((o) => !o)}
              title="Insert or copy dynamic variables ({{$timestamp}}, {{$guid}}, ...)"
            >
              {'{{$}}'}
            </Button>
            {dynVarOpen ? (
              <div className="absolute right-0 top-full z-30 mt-1 w-64 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 text-xs shadow-xl">
                <div className="mb-1.5 font-semibold text-[var(--pp-text)]">Dynamic Variables</div>
                <div className="space-y-1">
                  {[
                    ['$timestamp', 'Unix seconds'],
                    ['$isoTimestamp', 'ISO-8601 UTC'],
                    ['$guid', 'Random UUID v4'],
                    ['$randomInt', 'Integer 0–1000'],
                    ['$randomEmail', 'Synthetic email'],
                    ['$randomBoolean', 'true / false'],
                    ['$randomHexColor', 'Hex color'],
                  ].map(([tok, desc]) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`{{${tok}}}`);
                        setDynVarOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded px-2 py-1 text-left hover:bg-[var(--pp-surface-elevated)]"
                    >
                      <span className="font-mono text-[var(--pp-accent)]">{`{{${tok}}}`}</span>
                      <span className="text-[10px] text-[var(--pp-text-muted)]">{desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setCodeModalOpen(true)}
            title="Generate code snippet"
          >
            <Code2 className="h-3.5 w-3.5" /> Code
          </Button>
          {presenceMembers
            .filter((m) => m.requestId === req.id)
            .slice(0, 3)
            .map((m) => (
              <span
                key={m.socketId}
                title={`${m.displayName} (${m.email}) is viewing this request`}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
              >
                {(m.displayName || m.email).slice(0, 2).toUpperCase()}
              </span>
            ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const link = await postpeckerApi.shareCollection(req.collectionId);
              const docsUrl = `${window.location.origin}/docs/${link.token}`;
              navigator.clipboard?.writeText(docsUrl);
              setShareNote(`Docs Portal link copied (/docs/${link.token})`);
            }}
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!activeTab.dirty || saveMutation.isPending}
            onClick={() => saveMutation.mutate(activeTab)}
          >
            <Save className="h-3.5 w-3.5" /> {saveMutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>

      {executionMode === 'browser-direct' ? (
        <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Browser-Direct mode sends via browser <code>fetch()</code> and is restricted by target CORS headers. Switch to Backend Runner for unrestricted local/API testing.
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] p-3">
        <select
          aria-label="HTTP Method"
          value={STANDARD_METHODS.includes(req.method) ? req.method : 'CUSTOM'}
          onChange={async (e) => {
            const val = e.target.value;
            if (val === 'CUSTOM') {
              const custom = await uiPrompt('Custom HTTP Method', { defaultValue: req.method });
              if (custom?.trim()) updateActiveDraft((p) => ({ ...p, method: custom.trim().toUpperCase() }));
            } else {
              updateActiveDraft((p) => ({ ...p, method: val }));
            }
          }}
          className="rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface-elevated)] px-2.5 py-1.5 font-mono text-xs font-bold text-[var(--pp-text)]"
        >
          {STANDARD_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
          {!STANDARD_METHODS.includes(req.method) ? (
            <option value={req.method}>{req.method}</option>
          ) : null}
          <option value="CUSTOM">Custom…</option>
        </select>

        <div
          className="relative min-w-0 flex-1 rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] focus-within:border-[var(--pp-accent)] sm:min-w-64"
          onMouseEnter={() => setUrlHovered(true)}
          onMouseLeave={() => setUrlHovered(false)}
        >
          <div
            ref={urlOverlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre px-3 py-1.5 font-mono text-xs"
          >
            {(() => {
              const activeCol = collections.find((c) => c.id === req.collectionId);
              const envSet = new Set(
                (activeEnv?.variables ?? []).filter((v) => v.enabled && v.value !== '').map((v) => v.key),
              );
              const colSet = new Set(
                (activeCol?.variables ?? []).filter((v) => v.enabled && v.value !== '').map((v) => v.key),
              );
              return req.urlTemplate
                .split(/(\{\{[^}]+\}\}|(?<=\/):[a-zA-Z_][a-zA-Z0-9_]*)/g)
                .map((part, idx) => {
                  if (!part) return null;
                  if (part.startsWith('{{') && part.endsWith('}}')) {
                    const key = part.slice(2, -2).trim();
                    const isSet = key.startsWith('$') || envSet.has(key) || colSet.has(key);
                    return (
                      <span
                        key={idx}
                        className={
                          isSet
                            ? 'font-semibold text-[#13734A] dark:text-[#6EE7A0]'
                            : 'font-semibold text-[#B42318] dark:text-[#FF9C93]'
                        }
                      >
                        {part}
                      </span>
                    );
                  }
                  if (part.startsWith(':')) {
                    return (
                      <span key={idx} className="font-semibold text-[#5145CD] dark:text-[#5EEAD4]">
                        {part}
                      </span>
                    );
                  }
                  return (
                    <span key={idx} className="text-[var(--pp-text)]">
                      {part}
                    </span>
                  );
                });
            })()}
          </div>
          <input
            aria-label="Request URL"
            type="text"
            value={req.urlTemplate}
            list={/\{\{[^}]*$/.test(req.urlTemplate) ? 'pp-url-var-suggestions' : undefined}
            onScroll={(e) => {
              if (urlOverlayRef.current) {
                urlOverlayRef.current.scrollLeft = e.currentTarget.scrollLeft;
              }
            }}
            onChange={(e) => {
              if (urlOverlayRef.current) {
                urlOverlayRef.current.scrollLeft = e.currentTarget.scrollLeft;
              }
              updateActiveDraft((p) => ({ ...p, urlTemplate: e.target.value }));
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData?.getData('text') ?? '';
              const parsed = parseCurlCommand(pasted);
              if (!parsed) return;
              e.preventDefault();
              updateActiveDraft((p) => ({
                ...p,
                method: parsed.method,
                urlTemplate: parsed.url,
                headers: parsed.headers.map((h) => ({ id: `kv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, key: h.key, value: h.value, enabled: true })),
                body: parsed.bodyRaw !== null
                  ? { mode: 'raw', language: parsed.bodyRaw.trim().startsWith('{') || parsed.bodyRaw.trim().startsWith('[') ? 'json' : 'text', raw: parsed.bodyRaw }
                  : p.body,
                auth: parsed.basicAuth
                  ? { type: 'basic', username: parsed.basicAuth.username, password: parsed.basicAuth.password }
                  : p.auth,
              }));
            }}
            placeholder="https://api.example.com/v1/resource or {{baseUrl}}/health"
            className="relative z-10 w-full bg-transparent px-3 py-1.5 font-mono text-xs text-transparent caret-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] focus:outline-none selection:bg-[#5145CD]/25"
          />
          {/\{\{[^}]*$/.test(req.urlTemplate) ? (
            <datalist id="pp-url-var-suggestions">
              {buildVariableSuggestions(
                activeEnv?.variables ?? [],
                collections.find((c) => c.id === req.collectionId)?.variables ?? [],
                useAppStore.getState().globalVariablesByWorkspace[activeWorkspaceId] ?? [],
              ).map((s) => (
                <option
                  key={`${s.scope}-${s.key}`}
                  value={`${req.urlTemplate.replace(/\{\{[^}]*$/, '')}{{${s.key}}}`}
                >
                  {`${s.scope}: ${s.isSecret ? '••••••' : s.value}`}
                </option>
              ))}
            </datalist>
          ) : null}
          {urlHovered && req.urlTemplate.trim() !== ''
            ? (() => {
                const activeCol = collections.find((c) => c.id === req.collectionId);
                const preview = resolveUrlPreview(
                  req.urlTemplate,
                  activeEnv?.variables ?? [],
                  activeCol?.variables ?? [],
                  pathVarsByRequestId[req.id] ?? {},
                );
                if (preview.resolvedUrl === req.urlTemplate && preview.usedUrlVars.length === 0) {
                  return null;
                }
                return (
                  <div
                    role="tooltip"
                    aria-label="Resolved URL preview"
                    className="absolute left-0 top-full z-40 mt-1 w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5 text-xs shadow-xl"
                  >
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--pp-text-muted)]">
                      Resolved Request URL
                    </div>
                    <div className="break-all rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1.5 font-mono text-xs text-[var(--pp-text)]">
                      {preview.resolvedUrl}
                    </div>
                    {preview.usedUrlVars.length > 0 ? (
                      <div className="mt-2 space-y-1">
                        {preview.usedUrlVars.map((item) => (
                          <div key={item.key} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-[var(--pp-text-muted)]">{`{{${item.key}}}`}</span>
                            <span className="truncate font-mono">
                              {item.value === null ? (
                                <span className="font-semibold text-rose-600 dark:text-rose-400">Unresolved</span>
                              ) : item.value === '' ? (
                                <span className="font-semibold text-rose-600 dark:text-rose-400">(not set)</span>
                              ) : item.isSecret ? (
                                <span className="text-emerald-600 dark:text-emerald-400">••••••</span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">{item.value}</span>
                              )}
                            </span>
                            <span className="shrink-0 text-[10px] text-[var(--pp-text-muted)]">{item.scope}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })()
            : null}
        </div>

        {isSending ? (
          <Button variant="danger" onClick={() => cancelRequestRun(req.id)}>
            <Square className="h-3.5 w-3.5" /> Cancel
          </Button>
        ) : (
          <Button variant="primary" disabled={Boolean(targetValidationError)} onClick={handleSend}>
            <Play className="h-3.5 w-3.5" /> Send
          </Button>
        )}

        {(() => {
          const activeRequestCol = collections.find((c) => c.id === req.collectionId);
          const roleReadOnly = useAppStore.getState().userRole === 'VIEWER' || useAppStore.getState().userRole === 'TESTER';
          const joinedReadOnly = Boolean(
            activeRequestCol &&
              (Boolean((activeRequestCol as { isJoined?: boolean }).isJoined) ||
                activeRequestCol.workspaceId !== activeWorkspaceId),
          );
          const isReadOnly = roleReadOnly || joinedReadOnly;
          return (
            <Button
              variant="secondary"
              disabled={!activeTab.dirty || saveMutation.isPending || isReadOnly}
              onClick={() => saveMutation.mutate(activeTab)}
            >
              <Save className="h-3.5 w-3.5" />{' '}
              {isReadOnly ? 'View Only' : saveMutation.isPending ? 'Saving…' : 'Save'}
            </Button>
          );
        })()}
        {environments.length >= 2 ? (
          <Button
            size="sm"
            variant="ghost"
            title="Optional: Run this request across multiple environments side-by-side"
            onClick={() => setMultiEnvOpen(true)}
          >
            <GitCompare className="h-3.5 w-3.5" /> Compare Envs
          </Button>
        ) : null}
      </div>
      <MultiEnvModal
        open={multiEnvOpen}
        onClose={() => setMultiEnvOpen(false)}
        request={req}
        environments={environments}
      />

      {(() => {
        const usedVars = extractTemplateVariables(req);
        if (usedVars.length === 0) return null;
        const activeCol = collections.find((c) => c.id === req.collectionId);
        const colMap = new Map((activeCol?.variables ?? []).filter((v) => v.enabled).map((v) => [v.key, v]));
        const envMap = new Map((activeEnv?.variables ?? []).filter((v) => v.enabled).map((v) => [v.key, v]));
        const missingVars = usedVars.filter((k) => !colMap.has(k) && !envMap.has(k));

        const saveVarValue = async (target: 'collection' | 'environment', key: string, value: string) => {
          setHoverVarSaving(true);
          setSaveError(null);
          try {
            if (target === 'environment' && activeEnv) {
              const nextVars = [...activeEnv.variables];
              const idx = nextVars.findIndex((v) => v.key === key);
              if (idx >= 0) nextVars[idx] = { ...nextVars[idx]!, value, enabled: true };
              else nextVars.push({ id: safeUuid(), key, value, isSecret: false, enabled: true });
              const savedEnv = await postpeckerApi.saveEnvironment({ ...activeEnv, variables: nextVars });
              queryClient.setQueriesData<{ items: Environment[] }>(
                { queryKey: ['environments', activeWorkspaceId] },
                (old) =>
                  old
                    ? { ...old, items: old.items.map((e) => (e.id === savedEnv.id ? savedEnv : e)) }
                    : old,
              );
              await queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
            } else if (activeCol) {
              const nextVars = [...activeCol.variables];
              const idx = nextVars.findIndex((v) => v.key === key);
              if (idx >= 0) nextVars[idx] = { ...nextVars[idx]!, value, enabled: true };
              else nextVars.push({ id: safeUuid(), key, value, isSecret: false, enabled: true });
              const updatedCol = await postpeckerApi.updateCollection(activeCol.id, { variables: nextVars });
              queryClient.setQueriesData<{ items: Collection[]; folders: unknown[]; requests: unknown[] }>(
                { queryKey: ['workspace-tree', activeWorkspaceId] },
                (old) =>
                  old
                    ? { ...old, items: old.items.map((c) => (c.id === updatedCol.id ? updatedCol : c)) }
                    : old,
              );
              await queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
            }
            setHoveredVar(null);
            setPinnedVar(null);
          } catch (err) {
            setSaveError(err instanceof Error ? err.message : 'Failed to save variable');
          } finally {
            setHoverVarSaving(false);
          }
        };

        const autoCreateMissing = async () => {
          if (!activeCol || missingVars.length === 0) return;
          setHoverVarSaving(true);
          try {
            const existingKeys = new Set(activeCol.variables.map((v) => v.key));
            const additions = missingVars
              .filter((k) => !existingKeys.has(k))
              .map((k) => ({ id: safeUuid(), key: k, value: '', isSecret: false, enabled: true }));
            if (additions.length > 0) {
              await postpeckerApi.updateCollection(activeCol.id, {
                variables: [...activeCol.variables, ...additions],
              });
              queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
            }
          } finally {
            setHoverVarSaving(false);
          }
        };

        return (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-1.5 text-[11px]">
            <span className="text-[var(--pp-text-muted)]">Variables:</span>
            {usedVars.map((varName) => {
              const envEntry = envMap.get(varName);
              const colEntry = colMap.get(varName);
              const resolved = envEntry ?? colEntry;
              const scopeLabel = envEntry
                ? `Environment (${activeEnv?.name})`
                : colEntry
                  ? `Collection (${activeCol?.name})`
                  : 'Unresolved';
              const isOpen = hoveredVar === varName || pinnedVar === varName;

              const currentColValue = colEntry ? (colEntry.isSecret ? '' : colEntry.value) : '';
              const currentEnvValue = envEntry ? (envEntry.isSecret ? '' : envEntry.value) : '';
              const colChanged = hoverVarDraft !== currentColValue || !colEntry;
              const envChanged = hoverVarDraft !== currentEnvValue || !envEntry;

              return (
                <div
                  key={varName}
                  className="relative inline-block"
                  onMouseEnter={() => {
                    if (!pinnedVar && hoveredVar !== varName) {
                      setHoveredVar(varName);
                      setHoverVarDraft(resolved?.isSecret ? '' : (resolved?.value ?? ''));
                    }
                  }}
                  onMouseLeave={() => {
                    if (pinnedVar !== varName && hoveredVar === varName && !hoverVarSaving) {
                      setHoveredVar(null);
                    }
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (pinnedVar === varName) {
                        setPinnedVar(null);
                        setHoveredVar(null);
                      } else {
                        setPinnedVar(varName);
                        setHoveredVar(varName);
                        setHoverVarDraft(resolved?.isSecret ? '' : (resolved?.value ?? ''));
                      }
                    }}
                    className={`rounded border px-1.5 py-0.5 font-mono transition-colors ${
                      resolved && resolved.value !== ''
                        ? 'border-[#13734A]/35 bg-[#13734A]/12 text-[#13734A] dark:border-[#6EE7A0]/40 dark:bg-[#6EE7A0]/15 dark:text-[#6EE7A0]'
                        : 'border-[#B42318]/40 bg-[#B42318]/12 text-[#B42318] dark:border-[#FF9C93]/50 dark:bg-[#FF9C93]/15 dark:text-[#FF9C93]'
                    }`}
                  >
                    {`{{${varName}}}`}
                  </button>

                  {isOpen ? (
                    <div className="absolute left-0 top-full z-40 pt-1">
                      <div
                        role="dialog"
                        aria-label={`Variable ${varName}`}
                        className="w-80 rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5 shadow-xl"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[var(--pp-text)]">{`{{${varName}}}`}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-[var(--pp-text-muted)]">{scopeLabel}</span>
                            <button
                              type="button"
                              aria-label={`Close ${varName} editor`}
                              onClick={() => {
                                setPinnedVar(null);
                                setHoveredVar(null);
                              }}
                              className="rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          aria-label={`Set value for ${varName}`}
                          placeholder="Enter variable value..."
                          value={hoverVarDraft}
                          onFocus={() => {
                            setPinnedVar(varName);
                            setHoveredVar(varName);
                          }}
                          onChange={(e) => setHoverVarDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (activeEnv ? envChanged : colChanged)) {
                              void saveVarValue(activeEnv ? 'environment' : 'collection', varName, hoverVarDraft);
                            } else if (e.key === 'Escape') {
                              setPinnedVar(null);
                              setHoveredVar(null);
                            }
                          }}
                          className="mb-2 w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeCol ? (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={hoverVarSaving || !colChanged}
                                onClick={() => void saveVarValue('collection', varName, hoverVarDraft)}
                              >
                                {hoverVarSaving ? 'Saving…' : 'Set in Collection'}
                              </Button>
                            ) : null}
                            {activeEnv ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={hoverVarSaving || !envChanged}
                                onClick={() => void saveVarValue('environment', varName, hoverVarDraft)}
                              >
                                {hoverVarSaving ? 'Saving…' : 'Set in Env'}
                              </Button>
                            ) : null}
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setPinnedVar(null);
                              setHoveredVar(null);
                            }}
                          >
                            Close
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {missingVars.length > 0 && activeCol ? (
              <button
                type="button"
                disabled={hoverVarSaving}
                onClick={() => void autoCreateMissing()}
                className="ml-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--pp-accent)] hover:bg-[var(--pp-surface-elevated)]"
              >
                + Auto-create {missingVars.length} collection {missingVars.length === 1 ? 'var' : 'vars'}
              </button>
            ) : null}
          </div>
        );
      })()}

      {targetValidationError ? (
        <div role="alert" className="bg-amber-500/15 px-4 py-1.5 text-xs text-amber-600 dark:text-amber-300">
          {targetValidationError}
        </div>
      ) : null}

      {saveError ? (
        <div role="alert" className="bg-rose-500/15 px-4 py-1.5 text-xs text-rose-700 dark:text-rose-400">
          {saveError}
        </div>
      ) : null}

      <div className="flex items-center gap-4 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-4 text-xs">
        {(['docs', 'params', 'auth', 'headers', 'body', 'scripts', 'streams', 'settings'] as const).map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setPanel(tabKey)}
            className={`py-2 capitalize ${
              panel === tabKey
                ? 'border-b-2 border-[var(--pp-accent)] font-semibold text-[var(--pp-text)]'
                : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
            }`}
          >
            {tabKey}
            {tabKey === 'params' && req.queryParams.length > 0 ? ` (${req.queryParams.length})` : ''}
            {tabKey === 'headers' && req.headers.length > 0 ? ` (${req.headers.length})` : ''}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto bg-[var(--pp-bg)] p-4">
        {panel === 'docs' ? (
          <div className="grid gap-4 text-xs md:grid-cols-2">
            <div className="space-y-3">
              <div className="font-semibold text-[var(--pp-text)]">Documentation</div>
              <textarea
                rows={5}
                placeholder="Describe this endpoint, expected payloads, and error codes..."
                value={req.documentation}
                onChange={(e) => updateActiveDraft((p) => ({ ...p, documentation: e.target.value }))}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 text-xs text-[var(--pp-text)]"
              />
              <div className="font-semibold text-[var(--pp-text)]">Revision History</div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {(revisionsQuery.data?.items ?? []).length === 0 ? (
                  <p className="text-[var(--pp-text-muted)]">Save changes to record version revisions.</p>
                ) : (
                  revisionsQuery.data?.items.map((rev) => (
                    <div key={rev.id} className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1">
                      <span>v{rev.version} · {rev.authorEmail}</span>
                      <span className="text-[11px] text-[var(--pp-text-muted)]">{rev.createdAt.slice(0, 19)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="space-y-3">
              <div className="font-semibold text-[var(--pp-text)]">Team Comments</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add a comment..."
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                />
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!commentInput.trim() || addCommentMutation.isPending}
                  onClick={() => addCommentMutation.mutate(commentInput.trim())}
                >
                  Post
                </Button>
              </div>
              <div className="max-h-52 space-y-1.5 overflow-y-auto">
                {(commentsQuery.data?.items ?? []).map((c) => (
                  <div key={c.id} className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                    <div className="flex items-center justify-between text-[11px] text-[var(--pp-text-muted)]">
                      <span>{c.authorEmail}</span>
                      <span>{c.createdAt.slice(0, 19)}</span>
                    </div>
                    <div className="mt-1 text-[var(--pp-text)]">{c.body}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {panel === 'params' || panel === 'headers' ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--pp-text-muted)]">
                {panel === 'params'
                  ? 'Ordered query parameters (appended after any ?query in URL; duplicate keys preserved)'
                  : 'Ordered headers (duplicate keys preserved)'}
              </span>
              <div className="flex items-center gap-2">
                {panel === 'headers' ? (
                  <select
                    aria-label="Quick add common header"
                    value=""
                    onChange={(e) => {
                      const chosen = QUICK_HEADER_PRESETS.find((p) => p.label === e.target.value);
                      if (!chosen) return;
                      updateActiveDraft((p) => ({
                        ...p,
                        headers: [
                          ...p.headers,
                          { id: `kv-${Date.now()}`, key: chosen.key, value: chosen.value, enabled: true },
                        ],
                      }));
                    }}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-xs text-[var(--pp-text)]"
                  >
                    <option value="">+ Common header…</option>
                    {QUICK_HEADER_PRESETS.map((p) => (
                      <option key={p.label} value={p.label}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setBulkEditKv((v) => !v)}
                >
                  {bulkEditKv ? 'Key-Value Edit' : 'Bulk Edit'}
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    updateActiveDraft((p) => ({
                      ...p,
                      [panel === 'params' ? 'queryParams' : 'headers']: [
                        ...p[panel === 'params' ? 'queryParams' : 'headers'],
                        { id: `kv-${Date.now()}`, key: '', value: '', enabled: true },
                      ],
                    }))
                  }
                >
                  + Add row
                </Button>
              </div>
            </div>
            {panel === 'headers' ? (
              <datalist id="pp-common-header-keys">
                {COMMON_HEADER_KEYS.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            ) : null}
            {bulkEditKv ? (
              <textarea
                rows={7}
                aria-label={`Bulk edit ${panel}`}
                placeholder={panel === 'params' ? 'page: 1\nlimit: 20\n// disabledKey: value' : 'Content-Type: application/json\nAccept: application/json\n// X-Debug: 1'}
                value={(panel === 'params' ? req.queryParams : req.headers)
                  .map((entry) => `${entry.enabled ? '' : '// '}${entry.key}: ${entry.value}`)
                  .join('\n')}
                onChange={(e) => {
                  const nextRows = e.target.value
                    .split('\n')
                    .filter((line) => line.trim() !== '')
                    .map((line, i) => {
                      const disabled = /^\s*(?:\/\/|#)/.test(line);
                      const clean = disabled ? line.replace(/^\s*(?:\/\/|#)\s*/, '') : line;
                      const sep = clean.indexOf(':');
                      const key = sep >= 0 ? clean.slice(0, sep).trim() : clean.trim();
                      const value = sep >= 0 ? clean.slice(sep + 1).trim() : '';
                      return { id: `kv-bulk-${Date.now()}-${i}`, key, value, enabled: !disabled };
                    });
                  updateActiveDraft((p) => ({
                    ...p,
                    [panel === 'params' ? 'queryParams' : 'headers']: nextRows,
                  }));
                }}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
              />
            ) : (panel === 'params' ? req.queryParams : req.headers).map((entry, idx) => (
              <div key={entry.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={entry.enabled}
                  aria-label={`Enable ${panel} row ${idx + 1}`}
                  onChange={(e) =>
                    updateKVList(panel === 'params' ? 'queryParams' : 'headers', idx, {
                      enabled: e.target.checked,
                    })
                  }
                />
                <input
                  type="text"
                  value={entry.key}
                  placeholder="Key"
                  list={panel === 'headers' ? 'pp-common-header-keys' : undefined}
                  onChange={(e) =>
                    updateKVList(panel === 'params' ? 'queryParams' : 'headers', idx, {
                      key: e.target.value,
                    })
                  }
                  className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  value={entry.value}
                  placeholder="Value"
                  list={
                    panel === 'headers' && HEADER_VALUE_PRESETS[entry.key.trim().toLowerCase()]
                      ? `pp-header-vals-${idx}`
                      : undefined
                  }
                  onChange={(e) =>
                    updateKVList(panel === 'params' ? 'queryParams' : 'headers', idx, {
                      value: e.target.value,
                    })
                  }
                  className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                />
                {panel === 'headers' && HEADER_VALUE_PRESETS[entry.key.trim().toLowerCase()] ? (
                  <datalist id={`pp-header-vals-${idx}`}>
                    {HEADER_VALUE_PRESETS[entry.key.trim().toLowerCase()]!.map((val) => (
                      <option key={val} value={val} />
                    ))}
                  </datalist>
                ) : null}
                <button
                  type="button"
                  aria-label="Remove row"
                  onClick={() =>
                    updateActiveDraft((p) => ({
                      ...p,
                      [panel === 'params' ? 'queryParams' : 'headers']: p[
                        panel === 'params' ? 'queryParams' : 'headers'
                      ].filter((_, i) => i !== idx),
                    }))
                  }
                  className="p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {panel === 'params' && extractPathVariables(req.urlTemplate).length > 0 ? (
              <div className="mt-4 space-y-2 border-t border-[var(--pp-border)] pt-3">
                <span className="block text-xs font-medium text-[var(--pp-text-muted)]">
                  Path Variables (detected from :param segments in URL)
                </span>
                {extractPathVariables(req.urlTemplate).map((varName) => (
                  <div key={varName} className="flex items-center gap-2">
                    <span className="w-44 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-xs text-[var(--pp-text-muted)]">
                      :{varName}
                    </span>
                    <input
                      type="text"
                      aria-label={`Path variable ${varName}`}
                      placeholder={`Value for :${varName}`}
                      value={pathVarsByRequestId[req.id]?.[varName] ?? ''}
                      onChange={(e) =>
                        setPathVarsByRequestId((prev) => ({
                          ...prev,
                          [req.id]: {
                            ...(prev[req.id] ?? {}),
                            [varName]: e.target.value,
                          },
                        }))
                      }
                      className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {panel === 'auth' ? (
          <div className="max-w-lg space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <Badge tone="neutral">
                Effective auth:{' '}
                {req.auth.type === 'inherit'
                  ? 'Inherited from folder / collection / workspace'
                  : req.auth.type === 'apikey'
                    ? `API Key (${req.auth.in})`
                    : req.auth.type.toUpperCase()}
              </Badge>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-[var(--pp-text-muted)]">Authorization Type</span>
              <select
                value={req.auth.type}
                onChange={(e) => {
                  const t = e.target.value as RequestDefinition['auth']['type'];
                  if (t === 'inherit') updateActiveDraft((p) => ({ ...p, auth: { type: 'inherit' } }));
                  else if (t === 'none') updateActiveDraft((p) => ({ ...p, auth: { type: 'none' } }));
                  else if (t === 'bearer')
                    updateActiveDraft((p) => ({ ...p, auth: { type: 'bearer', token: '', prefix: 'Bearer' } }));
                  else if (t === 'basic')
                    updateActiveDraft((p) => ({ ...p, auth: { type: 'basic', username: '', password: '' } }));
                  else if (t === 'apikey')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: { type: 'apikey', key: 'X-API-Key', value: '', in: 'header' },
                    }));
                  else if (t === 'oauth2')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'oauth2',
                        grantType: 'client_credentials',
                        accessToken: '',
                        tokenUrl: '',
                        authorizationUrl: '',
                        clientId: '',
                        scope: '',
                        headerPrefix: 'Bearer',
                      },
                    }));
                  else if (t === 'awsv4')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'awsv4',
                        accessKeyId: '',
                        secretAccessKey: '',
                        sessionToken: '',
                        region: 'us-east-1',
                        service: 'execute-api',
                      },
                    }));
                  else if (t === 'oauth1')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'oauth1',
                        consumerKey: '',
                        consumerSecret: '',
                        token: '',
                        tokenSecret: '',
                      },
                    }));
                  else if (t === 'digest')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'digest',
                        username: '',
                        password: '',
                        challengeHeader: '',
                      },
                    }));
                  else if (t === 'ntlm')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'ntlm',
                        username: '',
                        password: '',
                        domain: '',
                        workstation: '',
                      },
                    }));
                  else if (t === 'hawk')
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'hawk',
                        authId: '',
                        authKey: '',
                        algorithm: 'sha256',
                      },
                    }));
                }}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-[var(--pp-text)]"
              >
                <option value="inherit">Inherit from parent</option>
                <option value="none">No Auth</option>
                <option value="bearer">Bearer Token</option>
                <option value="basic">Basic Auth</option>
                <option value="apikey">API Key</option>
                <option value="oauth2">OAuth 2.0 (PKCE / Client Credentials)</option>
                <option value="awsv4">AWS Signature v4</option>
                <option value="oauth1">OAuth 1.0 (HMAC-SHA1)</option>
                <option value="digest">Digest Auth</option>
                <option value="ntlm">NTLM Auth</option>
                <option value="hawk">Hawk Auth</option>
              </select>
            </label>

            {req.auth.type === 'bearer' ? (
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Token (supports {'{{variable}}'})</span>
                <input
                  type="text"
                  value={req.auth.token}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: { type: 'bearer', token: e.target.value, prefix: 'Bearer' },
                    }))
                  }
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              </label>
            ) : null}

            {req.auth.type === 'basic' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Username"
                  value={req.auth.username}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'basic',
                        username: e.target.value,
                        password: p.auth.type === 'basic' ? p.auth.password : '',
                      },
                    }))
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Password"
                  value={req.auth.password}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'basic',
                        username: p.auth.type === 'basic' ? p.auth.username : '',
                        password: e.target.value,
                      },
                    }))
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              </div>
            ) : null}

            {req.auth.type === 'apikey' ? (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Header / Query key"
                  value={req.auth.key}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'apikey',
                        key: e.target.value,
                        value: p.auth.type === 'apikey' ? p.auth.value : '',
                        in: p.auth.type === 'apikey' ? p.auth.in : 'header',
                      },
                    }))
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Value"
                  value={req.auth.value}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'apikey',
                        key: p.auth.type === 'apikey' ? p.auth.key : 'X-API-Key',
                        value: e.target.value,
                        in: p.auth.type === 'apikey' ? p.auth.in : 'header',
                      },
                    }))
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <select
                  value={req.auth.in}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      auth: {
                        type: 'apikey',
                        key: p.auth.type === 'apikey' ? p.auth.key : 'X-API-Key',
                        value: p.auth.type === 'apikey' ? p.auth.value : '',
                        in: e.target.value as 'header' | 'query',
                      },
                    }))
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1.5 text-[var(--pp-text)]"
                >
                  <option value="header">Header</option>
                  <option value="query">Query</option>
                </select>
              </div>
            ) : null}

            {req.auth.type === 'oauth2' ? (
              <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="OAuth2 Grant Type"
                    value={req.auth.grantType}
                    onChange={(e) =>
                      updateActiveDraft((p) =>
                        p.auth.type === 'oauth2'
                          ? {
                              ...p,
                              auth: {
                                ...p.auth,
                                grantType: e.target.value as 'authorization_code_pkce' | 'client_credentials',
                              },
                            }
                          : p,
                      )
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
                  >
                    <option value="client_credentials">Client Credentials</option>
                    <option value="authorization_code_pkce">Authorization Code (PKCE)</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Client ID"
                    value={req.auth.clientId}
                    onChange={(e) =>
                      updateActiveDraft((p) =>
                        p.auth.type === 'oauth2' ? { ...p, auth: { ...p.auth, clientId: e.target.value } } : p,
                      )
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Token URL (https://auth.example.com/oauth/token)"
                  value={req.auth.tokenUrl}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'oauth2' ? { ...p, auth: { ...p.auth, tokenUrl: e.target.value } } : p,
                    )
                  }
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                />
                {req.auth.grantType === 'authorization_code_pkce' ? (
                  <input
                    type="text"
                    placeholder="Authorization URL (https://auth.example.com/authorize)"
                    value={req.auth.authorizationUrl}
                    onChange={(e) =>
                      updateActiveDraft((p) =>
                        p.auth.type === 'oauth2'
                          ? { ...p, auth: { ...p.auth, authorizationUrl: e.target.value } }
                          : p,
                      )
                    }
                    className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                  />
                ) : null}
                <input
                  type="password"
                  placeholder="Access Token (fetched or pasted)"
                  value={req.auth.accessToken}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'oauth2' ? { ...p, auth: { ...p.auth, accessToken: e.target.value } } : p,
                    )
                  }
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                />
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      if (req.auth.type !== 'oauth2') return;
                      if (req.auth.grantType === 'client_credentials') {
                        const secret =
                          (await uiPrompt('OAuth2 Client Secret', {
                            message: 'Client Secret (not persisted in collection exports)',
                          })) ?? '';
                        const res = await postpeckerApi.oauth2ClientCredentials({
                          tokenUrl: req.auth.tokenUrl,
                          clientId: req.auth.clientId,
                          clientSecret: secret,
                          scope: req.auth.scope,
                        });
                        updateActiveDraft((p) =>
                          p.auth.type === 'oauth2' ? { ...p, auth: { ...p.auth, accessToken: res.accessToken } } : p,
                        );
                      } else {
                        const redirectUri = `${window.location.origin}/oauth2/callback`;
                        const start = await postpeckerApi.oauth2PkceStart({
                          authorizationUrl: req.auth.authorizationUrl,
                          clientId: req.auth.clientId,
                          redirectUri,
                          scope: req.auth.scope,
                        });
                        const code = await uiPrompt('OAuth2 Authorization Code', {
                          message: `Open this URL to authorize, then paste the returned ?code= value:\n${start.authorizationUrl}`,
                        });
                        if (!code?.trim()) return;
                        const exchanged = await postpeckerApi.oauth2PkceExchange({
                          tokenUrl: req.auth.tokenUrl,
                          clientId: req.auth.clientId,
                          code: code.trim(),
                          redirectUri,
                          state: start.state,
                        });
                        updateActiveDraft((p) =>
                          p.auth.type === 'oauth2'
                            ? { ...p, auth: { ...p.auth, accessToken: exchanged.accessToken } }
                            : p,
                        );
                      }
                    }}
                  >
                    Get New Access Token
                  </Button>
                </div>
              </div>
            ) : null}

            {req.auth.type === 'awsv4' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="AccessKeyId"
                  value={req.auth.accessKeyId}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'awsv4' ? { ...p, auth: { ...p.auth, accessKeyId: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="SecretAccessKey"
                  value={req.auth.secretAccessKey}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'awsv4' ? { ...p, auth: { ...p.auth, secretAccessKey: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="AWS Region (e.g. us-east-1)"
                  value={req.auth.region}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'awsv4' ? { ...p, auth: { ...p.auth, region: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Service Name (e.g. execute-api)"
                  value={req.auth.service}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'awsv4' ? { ...p, auth: { ...p.auth, service: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="Session Token (optional)"
                  value={req.auth.sessionToken}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'awsv4' ? { ...p, auth: { ...p.auth, sessionToken: e.target.value } } : p,
                    )
                  }
                  className="col-span-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              </div>
            ) : null}

            {req.auth.type === 'oauth1' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Consumer Key"
                  value={req.auth.consumerKey}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'oauth1' ? { ...p, auth: { ...p.auth, consumerKey: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="Consumer Secret"
                  value={req.auth.consumerSecret}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'oauth1' ? { ...p, auth: { ...p.auth, consumerSecret: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Token (optional)"
                  value={req.auth.token}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'oauth1' ? { ...p, auth: { ...p.auth, token: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="Token Secret (optional)"
                  value={req.auth.tokenSecret}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'oauth1' ? { ...p, auth: { ...p.auth, tokenSecret: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              </div>
            ) : null}

            {req.auth.type === 'digest' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Username"
                    value={req.auth.username}
                    onChange={(e) =>
                      updateActiveDraft((p) =>
                        p.auth.type === 'digest' ? { ...p, auth: { ...p.auth, username: e.target.value } } : p,
                      )
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type="password"
                    placeholder="Password"
                    value={req.auth.password}
                    onChange={(e) =>
                      updateActiveDraft((p) =>
                        p.auth.type === 'digest' ? { ...p, auth: { ...p.auth, password: e.target.value } } : p,
                      )
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                </div>
                <input
                  type="text"
                  placeholder='WWW-Authenticate Challenge Header (Digest realm="...", nonce="...")'
                  value={req.auth.challengeHeader}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'digest' ? { ...p, auth: { ...p.auth, challengeHeader: e.target.value } } : p,
                    )
                  }
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              </div>
            ) : null}

            {req.auth.type === 'ntlm' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Username"
                  value={req.auth.username}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'ntlm' ? { ...p, auth: { ...p.auth, username: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Password"
                  value={req.auth.password}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'ntlm' ? { ...p, auth: { ...p.auth, password: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Domain (optional)"
                  value={req.auth.domain}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'ntlm' ? { ...p, auth: { ...p.auth, domain: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Workstation (optional)"
                  value={req.auth.workstation}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'ntlm' ? { ...p, auth: { ...p.auth, workstation: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              </div>
            ) : null}

            {req.auth.type === 'hawk' ? (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Hawk Auth ID"
                  value={req.auth.authId}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'hawk' ? { ...p, auth: { ...p.auth, authId: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="Hawk Auth Key"
                  value={req.auth.authKey}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'hawk' ? { ...p, auth: { ...p.auth, authKey: e.target.value } } : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
                <select
                  value={req.auth.algorithm}
                  onChange={(e) =>
                    updateActiveDraft((p) =>
                      p.auth.type === 'hawk'
                        ? { ...p, auth: { ...p.auth, algorithm: e.target.value as 'sha256' | 'sha1' } }
                        : p,
                    )
                  }
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1.5 text-[var(--pp-text)]"
                >
                  <option value="sha256">sha256</option>
                  <option value="sha1">sha1</option>
                </select>
              </div>
            ) : null}
          </div>
        ) : null}

        {panel === 'body' ? (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {(['none', 'raw', 'urlencoded', 'multipart', 'binary', 'graphql'] as const).map((mode) => (
                <label key={mode} className="flex items-center gap-1 capitalize text-[var(--pp-text)]">
                  <input
                    type="radio"
                    name="body-mode"
                    checked={req.body.mode === mode}
                    onChange={() => {
                      setBodyError(null);
                      const cachedForReq = bodyDraftsByRequestId[req.id] ?? {};
                      setBodyDraftsByRequestId((prev) => ({
                        ...prev,
                        [req.id]: {
                          ...(prev[req.id] ?? {}),
                          [req.body.mode]: req.body,
                        },
                      }));
                      const restored = cachedForReq[mode];
                      if (restored) {
                        updateActiveDraft((p) => ({ ...p, body: restored }));
                        return;
                      }
                      if (mode === 'none') updateActiveDraft((p) => ({ ...p, body: { mode: 'none' } }));
                      else if (mode === 'raw')
                        updateActiveDraft((p) => ({
                          ...p,
                          body: { mode: 'raw', language: 'json', raw: '{\n  \n}' },
                        }));
                      else if (mode === 'urlencoded')
                        updateActiveDraft((p) => ({
                          ...p,
                          body: { mode: 'urlencoded', entries: [] },
                        }));
                      else if (mode === 'multipart')
                        updateActiveDraft((p) => ({
                          ...p,
                          body: { mode: 'multipart', entries: [] },
                        }));
                      else if (mode === 'binary')
                        updateActiveDraft((p) => ({
                          ...p,
                          body: { mode: 'binary', fileName: '', mimeType: 'application/octet-stream' },
                        }));
                      else if (mode === 'graphql')
                        updateActiveDraft((p) => ({
                          ...p,
                          body: { mode: 'graphql', query: '', variables: '{}' },
                        }));
                    }}
                  />
                  {mode}
                </label>
              ))}
            </div>

            {bodyError ? (
              <div role="alert" className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-rose-400">
                {bodyError}
              </div>
            ) : null}

            {req.body.mode === 'multipart' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--pp-text-muted)]">
                    Multipart form-data (max 5 MB per file, persisted with request)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        updateActiveDraft((p) =>
                          p.body.mode === 'multipart'
                            ? {
                                ...p,
                                body: {
                                  ...p.body,
                                  entries: [
                                    ...p.body.entries,
                                    { id: safeUuid(), fieldType: 'text', key: '', value: '', enabled: true },
                                  ],
                                },
                              }
                            : p,
                        )
                      }
                    >
                      + Text field
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        updateActiveDraft((p) =>
                          p.body.mode === 'multipart'
                            ? {
                                ...p,
                                body: {
                                  ...p.body,
                                  entries: [
                                    ...p.body.entries,
                                    {
                                      id: safeUuid(),
                                      fieldType: 'file',
                                      key: '',
                                      fileName: '',
                                      mimeType: 'application/octet-stream',
                                      enabled: true,
                                    },
                                  ],
                                },
                              }
                            : p,
                        )
                      }
                    >
                      + File field
                    </Button>
                  </div>
                </div>
                {req.body.entries.map((entry, idx) => (
                  <div key={entry.id} className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Enable multipart field ${idx + 1}`}
                      checked={entry.enabled}
                      onChange={(e) =>
                        updateActiveDraft((p) =>
                          p.body.mode === 'multipart'
                            ? {
                                ...p,
                                body: {
                                  ...p.body,
                                  entries: p.body.entries.map((item, i) =>
                                    i === idx ? { ...item, enabled: e.target.checked } : item,
                                  ),
                                },
                              }
                            : p,
                        )
                      }
                    />
                    <input
                      aria-label={`Multipart field ${idx + 1} key`}
                      placeholder="Key"
                      value={entry.key}
                      onChange={(e) =>
                        updateActiveDraft((p) =>
                          p.body.mode === 'multipart'
                            ? {
                                ...p,
                                body: {
                                  ...p.body,
                                  entries: p.body.entries.map((item, i) =>
                                    i === idx ? { ...item, key: e.target.value } : item,
                                  ),
                                },
                              }
                            : p,
                        )
                      }
                      className="w-36 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                    />
                    {entry.fieldType === 'text' ? (
                      <>
                        <input
                          aria-label={`Multipart field ${idx + 1} value`}
                          placeholder="Value"
                          value={entry.value}
                          onChange={(e) =>
                            updateActiveDraft((p) =>
                              p.body.mode === 'multipart'
                                ? {
                                    ...p,
                                    body: {
                                      ...p.body,
                                      entries: p.body.entries.map((item, i) =>
                                        i === idx && item.fieldType === 'text'
                                          ? { ...item, value: e.target.value }
                                          : item,
                                      ),
                                    },
                                  }
                                : p,
                            )
                          }
                          className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                        />
                        <input
                          aria-label={`Multipart field ${idx + 1} content type`}
                          placeholder="Content-Type (optional)"
                          value={entry.contentType ?? ''}
                          onChange={(e) =>
                            updateActiveDraft((p) =>
                              p.body.mode === 'multipart'
                                ? {
                                    ...p,
                                    body: {
                                      ...p.body,
                                      entries: p.body.entries.map((item, i) =>
                                        i === idx && item.fieldType === 'text'
                                          ? { ...item, contentType: e.target.value || undefined }
                                          : item,
                                      ),
                                    },
                                  }
                                : p,
                            )
                          }
                          className="w-40 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                        />
                      </>
                    ) : (
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <input
                          type="file"
                          aria-label={`Multipart field ${idx + 1} file`}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setBodyError(null);
                              const contentBase64 = await readFileAsBase64(file);
                              updateActiveDraft((p) =>
                                p.body.mode === 'multipart'
                                  ? {
                                      ...p,
                                      body: {
                                        ...p.body,
                                        entries: p.body.entries.map((item, i) =>
                                          i === idx && item.fieldType === 'file'
                                            ? {
                                                ...item,
                                                fileName: file.name,
                                                mimeType: file.type || 'application/octet-stream',
                                                contentBase64,
                                              }
                                            : item,
                                        ),
                                      },
                                    }
                                  : p,
                              );
                            } catch (err) {
                              setBodyError(err instanceof Error ? err.message : 'Failed to load file');
                            }
                          }}
                          className="text-xs text-[var(--pp-text)]"
                        />
                        {entry.fileName ? (
                          <span className="truncate font-mono text-[var(--pp-text-muted)]">
                            {entry.fileName} ({entry.mimeType || 'application/octet-stream'})
                          </span>
                        ) : null}
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove multipart field ${idx + 1}`}
                      onClick={() =>
                        updateActiveDraft((p) =>
                          p.body.mode === 'multipart'
                            ? { ...p, body: { ...p.body, entries: p.body.entries.filter((_, i) => i !== idx) } }
                            : p,
                        )
                      }
                      className="p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {req.body.mode === 'binary' ? (
              <div className="space-y-2">
                <p className="text-[var(--pp-text-muted)]">
                  Binary file upload (max 5 MB, stored with request on Save)
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    aria-label="Binary body file"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        setBodyError(null);
                        const contentBase64 = await readFileAsBase64(file);
                        updateActiveDraft((p) => ({
                          ...p,
                          body: {
                            mode: 'binary',
                            fileName: file.name,
                            mimeType: file.type || 'application/octet-stream',
                            contentBase64,
                          },
                        }));
                      } catch (err) {
                        setBodyError(err instanceof Error ? err.message : 'Failed to load binary file');
                      }
                    }}
                    className="text-xs text-[var(--pp-text)]"
                  />
                  <input
                    aria-label="Binary MIME type"
                    placeholder="MIME type"
                    value={req.body.mimeType}
                    onChange={(e) =>
                      updateActiveDraft((p) =>
                        p.body.mode === 'binary'
                          ? { ...p, body: { ...p.body, mimeType: e.target.value } }
                          : p,
                      )
                    }
                    className="w-56 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]"
                  />
                  {req.body.fileName ? (
                    <span className="font-mono text-[var(--pp-text-muted)]">
                      {req.body.fileName} ({req.body.contentBase64 ? Math.floor((req.body.contentBase64.length * 3) / 4) : 0} B)
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}

            {req.body.mode === 'urlencoded' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--pp-text-muted)]">Form fields (duplicate keys preserved)</span>
                  <Button size="sm" onClick={() => updateActiveDraft((p) => p.body.mode === 'urlencoded' ? {
                    ...p, body: { ...p.body, entries: [...p.body.entries, { id: safeUuid(), key: '', value: '', enabled: true }] },
                  } : p)}>+ Add row</Button>
                </div>
                {req.body.entries.map((entry, idx) => (
                  <div key={entry.id} className="flex items-center gap-2">
                    <input type="checkbox" aria-label={`Enable form field ${idx + 1}`} checked={entry.enabled}
                      onChange={(e) => updateActiveDraft((p) => p.body.mode === 'urlencoded' ? {
                        ...p, body: { ...p.body, entries: p.body.entries.map((item, i) => i === idx ? { ...item, enabled: e.target.checked } : item) },
                      } : p)} />
                    {(['key', 'value'] as const).map((field) => (
                      <input key={field} aria-label={`Form field ${idx + 1} ${field}`} placeholder={field === 'key' ? 'Key' : 'Value'} value={entry[field]}
                        onChange={(e) => updateActiveDraft((p) => p.body.mode === 'urlencoded' ? {
                          ...p, body: { ...p.body, entries: p.body.entries.map((item, i) => i === idx ? { ...item, [field]: e.target.value } : item) },
                        } : p)}
                        className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-xs text-[var(--pp-text)]" />
                    ))}
                    <button type="button" aria-label={`Remove form field ${idx + 1}`}
                      onClick={() => updateActiveDraft((p) => p.body.mode === 'urlencoded' ? {
                        ...p, body: { ...p.body, entries: p.body.entries.filter((_, i) => i !== idx) },
                      } : p)} className="p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            {req.body.mode === 'raw' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label="Raw body language"
                    value={req.body.language}
                    onChange={(e) =>
                      updateActiveDraft((p) => ({
                        ...p,
                        body: {
                          mode: 'raw',
                          language: e.target.value as 'json' | 'xml' | 'text' | 'html' | 'javascript',
                          raw: p.body.mode === 'raw' ? p.body.raw : '',
                        },
                      }))
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-xs text-[var(--pp-text)]"
                  >
                    <option value="json">JSON</option>
                    <option value="xml">XML</option>
                    <option value="html">HTML</option>
                    <option value="javascript">JavaScript</option>
                    <option value="text">Plain Text</option>
                  </select>
                  {req.body.language === 'json' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        if (req.body.mode !== 'raw') return;
                        try {
                          const formatted = beautifyJson(req.body.raw);
                          setBodyError(null);
                          updateActiveDraft((p) =>
                            p.body.mode === 'raw' ? { ...p, body: { ...p.body, raw: formatted } } : p,
                          );
                        } catch (err) {
                          setBodyError(err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON');
                        }
                      }}
                    >
                      Beautify
                    </Button>
                  ) : null}
                </div>
                <textarea
                  aria-label="Raw request body"
                  rows={10}
                  value={req.body.raw}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      body: {
                        mode: 'raw',
                        language: p.body.mode === 'raw' ? p.body.language : 'json',
                        raw: e.target.value,
                      },
                    }))
                  }
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5 font-mono text-xs text-[var(--pp-text)]"
                />
              </div>
            ) : null}

            {req.body.mode === 'graphql' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--pp-text-muted)]">GraphQL Query &amp; Variables</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={gqlIntrospecting || !req.urlTemplate.trim()}
                    onClick={async () => {
                      setGqlIntrospecting(true);
                      setBodyError(null);
                      try {
                        const introspectionReq: RequestDefinition = {
                          ...req,
                          method: 'POST',
                          body: {
                            mode: 'graphql',
                            query: '{ __schema { queryType { fields { name args { name } } } mutationType { fields { name args { name } } } } }',
                            variables: '{}',
                          },
                        };
                        const out = await postpeckerApi.executeViaBackend({
                          request: introspectionReq,
                          environmentVariables: activeEnv?.variables ?? [],
                          collectionVariables: collections.find((c) => c.id === req.collectionId)?.variables ?? [],
                          globalVariables: [],
                          iterationData: {},
                          executionMode: 'backend-runner',
                        });
                        const parsed = JSON.parse(out.bodyText || '{}') as {
                          data?: {
                            __schema?: {
                              queryType?: { fields?: Array<{ name: string; args?: Array<{ name: string }> }> };
                              mutationType?: { fields?: Array<{ name: string; args?: Array<{ name: string }> }> };
                            };
                          };
                        };
                        const fmt = (op: 'query' | 'mutation', f: { name: string; args?: Array<{ name: string }> }) => {
                          const argsStr = f.args?.length ? `(${f.args.map((a) => `${a.name}: ""`).join(', ')})` : '';
                          return `${op} { ${f.name}${argsStr} }`;
                        };
                        const qFields = (parsed.data?.__schema?.queryType?.fields ?? []).map((f) => fmt('query', f));
                        const mFields = (parsed.data?.__schema?.mutationType?.fields ?? []).map((f) => fmt('mutation', f));
                        setGqlSchemaFields([...qFields, ...mFields]);
                      } catch (err) {
                        setBodyError(err instanceof Error ? err.message : 'GraphQL introspection failed');
                      } finally {
                        setGqlIntrospecting(false);
                      }
                    }}
                  >
                    {gqlIntrospecting ? 'Fetching Schema…' : 'Fetch Schema'}
                  </Button>
                </div>
                {gqlSchemaFields.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">
                    {gqlSchemaFields.map((field) => (
                      <button
                        key={field}
                        type="button"
                        onClick={() =>
                          updateActiveDraft((p) =>
                            p.body.mode === 'graphql'
                              ? { ...p, body: { ...p.body, query: field } }
                              : p,
                          )
                        }
                        className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--pp-text)] hover:border-[var(--pp-accent)]"
                      >
                        {field}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="grid gap-2 md:grid-cols-2">
                  <textarea
                    rows={8}
                    placeholder="GraphQL Query"
                    value={req.body.query}
                    onChange={(e) =>
                      updateActiveDraft((p) => ({
                        ...p,
                        body: {
                          mode: 'graphql',
                          query: e.target.value,
                          variables: p.body.mode === 'graphql' ? p.body.variables : '{}',
                        },
                      }))
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-xs text-[var(--pp-text)]"
                  />
                  <textarea
                    rows={8}
                    placeholder="Variables JSON"
                    value={req.body.variables}
                    onChange={(e) =>
                      updateActiveDraft((p) => ({
                        ...p,
                        body: {
                          mode: 'graphql',
                          query: p.body.mode === 'graphql' ? p.body.query : '',
                          variables: e.target.value,
                        },
                      }))
                    }
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-xs text-[var(--pp-text)]"
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {panel === 'scripts' ? (
          <div className="space-y-3 text-xs">
            <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[var(--pp-text)]">Visual Test-Case Builder</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setVisualTests((prev) => [
                        ...prev,
                        { id: `vt-${Date.now()}`, kind: 'jsonPath', target: 'ok', expected: 'true', enabled: true },
                      ])
                    }
                  >
                    + Add Assertion
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const generatedLines = visualTests
                        .filter((t) => t.enabled)
                        .map((t) => {
                          if (t.kind === 'status') {
                            return `pm.test("Status is ${t.expected}", () => pm.response.to.have.status(${Number(t.expected) || 200}));`;
                          }
                          if (t.kind === 'latency') {
                            return `pm.test("Response time < ${t.expected}ms", () => pm.expect(pm.response.responseTime).to.be.below(${Number(t.expected) || 2000}));`;
                          }
                          if (t.kind === 'header') {
                            return `pm.test("Header ${t.target} matches", () => pm.expect(pm.response.headers.get(${JSON.stringify(t.target)}) || "").to.include(${JSON.stringify(t.expected)}));`;
                          }
                          const accessor = t.target
                            .split('.')
                            .filter(Boolean)
                            .map((k) => `[${JSON.stringify(k)}]`)
                            .join('');
                          return `pm.test("JSON ${t.target} == ${t.expected}", () => pm.expect(String(pm.response.json()${accessor})).to.equal(${JSON.stringify(t.expected)}));`;
                        });
                      const block = `// --- BEGIN VISUAL TESTS ---\n${generatedLines.join('\n')}\n// --- END VISUAL TESTS ---`;
                      updateActiveDraft((p) => {
                        const existing = p.scripts.postResponse.code.replace(
                          /\/\/ --- BEGIN VISUAL TESTS ---[\s\S]*?\/\/ --- END VISUAL TESTS ---\n*/g,
                          '',
                        ).trim();
                        const nextCode = existing ? `${block}\n\n${existing}` : block;
                        return {
                          ...p,
                          scripts: {
                            ...p.scripts,
                            postResponse: { ...p.scripts.postResponse, code: nextCode, approved: true },
                          },
                        };
                      });
                    }}
                  >
                    Apply to Post-Response
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                {visualTests.map((vt, idx) => (
                  <div key={vt.id} className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={vt.enabled}
                      onChange={(e) =>
                        setVisualTests((prev) => prev.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x)))
                      }
                    />
                    <select
                      value={vt.kind}
                      onChange={(e) =>
                        setVisualTests((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, kind: e.target.value as typeof vt.kind } : x)),
                        )
                      }
                      className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
                    >
                      <option value="status">Status Code</option>
                      <option value="latency">Max Latency (ms)</option>
                      <option value="header">Header Contains</option>
                      <option value="jsonPath">JSON Path Equals</option>
                    </select>
                    {(vt.kind === 'header' || vt.kind === 'jsonPath') ? (
                      <input
                        type="text"
                        placeholder={vt.kind === 'header' ? 'content-type' : 'data.id'}
                        value={vt.target}
                        onChange={(e) =>
                          setVisualTests((prev) => prev.map((x, i) => (i === idx ? { ...x, target: e.target.value } : x)))
                        }
                        className="w-36 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                      />
                    ) : null}
                    <input
                      type="text"
                      placeholder="Expected value"
                      value={vt.expected}
                      onChange={(e) =>
                        setVisualTests((prev) => prev.map((x, i) => (i === idx ? { ...x, expected: e.target.value } : x)))
                      }
                      className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => setVisualTests((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-[var(--pp-text-muted)] hover:text-rose-400"
                      title="Remove assertion"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5 text-[var(--pp-text-muted)]">
              <span>
                Isolated QuickJS sandbox: supports <code>pm.test</code>, <code>pm.expect</code>,{' '}
                <code>pm.response.code/json()/text()</code>, <code>pm.environment.get/set</code>,{' '}
                <code>pm.variables.get/set</code>, and <code>console.log</code>. Unapproved scripts are quarantined.
              </span>
            </div>
            {(['preRequest', 'postResponse'] as const).map((phase) => {
              const block = req.scripts[phase];
              const label = phase === 'preRequest' ? 'Pre-request Script' : 'Post-response Script';
              return (
                <div key={phase} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--pp-text)]">{label}</span>
                    <label className="flex items-center gap-1.5 text-[var(--pp-text)]">
                      <input
                        type="checkbox"
                        checked={block.approved}
                        onChange={(e) =>
                          updateActiveDraft((p) => ({
                            ...p,
                            scripts: {
                              ...p.scripts,
                              [phase]: { ...p.scripts[phase], approved: e.target.checked },
                            },
                          }))
                        }
                      />
                      <Badge tone={block.approved ? 'success' : 'warning'}>
                        {block.approved ? 'Approved' : 'Quarantined'}
                      </Badge>
                    </label>
                  </div>
                  <textarea
                    rows={5}
                    aria-label={label}
                    placeholder={
                      phase === 'preRequest'
                        ? '// e.g. pm.variables.set("ts", Date.now());'
                        : '// e.g. pm.test("Status 200", () => pm.expect(pm.response.code).to.equal(200));'
                    }
                    value={block.code}
                    onChange={(e) =>
                      updateActiveDraft((p) => ({
                        ...p,
                        scripts: {
                          ...p.scripts,
                          [phase]: { ...p.scripts[phase], code: e.target.value },
                        },
                      }))
                    }
                    className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
                  />
                </div>
              );
            })}
          </div>
        ) : null}

        {panel === 'settings' ? (
          <div className="grid max-w-lg grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--pp-text-muted)]">Timeout (ms)</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={req.settings.timeoutMs}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      settings: { ...p.settings, timeoutMs: Number(e.target.value) || 30000 },
                    }))
                  }
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                />
                <select
                  aria-label="Timeout preset"
                  value=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    updateActiveDraft((p) => ({
                      ...p,
                      settings: { ...p.settings, timeoutMs: Number(e.target.value) },
                    }));
                  }}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-1.5 py-1 text-[11px] text-[var(--pp-text)]"
                >
                  <option value="">Preset</option>
                  <option value="5000">5s</option>
                  <option value="15000">15s</option>
                  <option value="30000">30s</option>
                  <option value="60000">60s</option>
                </select>
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--pp-text-muted)]">Auto-Retry on 5xx / Network Error</span>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Retry count"
                  value={req.settings.retryCount ?? 0}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      settings: { ...p.settings, retryCount: Number(e.target.value) },
                    }))
                  }
                  className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                >
                  <option value={0}>No retries (0)</option>
                  <option value={1}>1 retry</option>
                  <option value={2}>2 retries</option>
                  <option value={3}>3 retries</option>
                  <option value={5}>5 retries</option>
                </select>
                <input
                  type="number"
                  min={100}
                  max={30000}
                  title="Retry delay (ms)"
                  value={req.settings.retryDelayMs ?? 500}
                  onChange={(e) =>
                    updateActiveDraft((p) => ({
                      ...p,
                      settings: { ...p.settings, retryDelayMs: Number(e.target.value) || 500 },
                    }))
                  }
                  className="w-20 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                />
              </div>
            </label>
            <label className="flex items-center gap-2 pt-5 text-[var(--pp-text)]">
              <input
                type="checkbox"
                checked={req.settings.verifyTls}
                onChange={(e) =>
                  updateActiveDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, verifyTls: e.target.checked },
                  }))
                }
              />
              Verify TLS Certificates (default on)
            </label>
            <label className="flex items-center gap-2 text-[var(--pp-text)]">
              <input
                type="checkbox"
                checked={req.settings.followRedirects}
                onChange={(e) =>
                  updateActiveDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, followRedirects: e.target.checked },
                  }))
                }
              />
              Follow Redirects
            </label>
            <label className="flex items-center gap-2 text-[var(--pp-text)]">
              <input
                type="checkbox"
                checked={req.settings.preserveHeaderOrder}
                onChange={(e) =>
                  updateActiveDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, preserveHeaderOrder: e.target.checked },
                  }))
                }
              />
              Preserve Header Order (Native HTTP)
            </label>
          </div>
        ) : null}

        {panel === 'streams' ? (
          <div className="max-w-2xl space-y-3 text-xs">
            <p className="text-[var(--pp-text-muted)]">
              Execute WebSocket (<code>ws://</code> / <code>wss://</code>) or Server-Sent Events (SSE) inspection against{' '}
              <code className="font-mono text-[var(--pp-text)]">{req.urlTemplate || '(enter URL above)'}</code>.
            </p>
            <div className="space-y-1.5">
              <label className="block text-[var(--pp-text-muted)]">WebSocket Initial Message(s) (one per line)</label>
              <textarea
                rows={3}
                value={wsMessage}
                onChange={(e) => setWsMessage(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[var(--pp-text)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={streamBusy || !req.urlTemplate.trim()}
                onClick={async () => {
                  setStreamBusy(true);
                  setStreamError(null);
                  try {
                    const messages = wsMessage.split('\n').map((m) => m.trim()).filter(Boolean);
                    const res = await postpeckerApi.inspectWs({ url: req.urlTemplate, messages, timeoutMs: 4000 });
                    setStreamResult(JSON.stringify(res, null, 2));
                  } catch (err) {
                    setStreamError(err instanceof Error ? err.message : 'WebSocket inspection failed');
                  } finally {
                    setStreamBusy(false);
                  }
                }}
              >
                Inspect WebSocket
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={streamBusy || !req.urlTemplate.trim()}
                onClick={async () => {
                  setStreamBusy(true);
                  setStreamError(null);
                  try {
                    const res = await postpeckerApi.inspectSse({ url: req.urlTemplate, maxEvents: 20, timeoutMs: 4000 });
                    setStreamResult(JSON.stringify(res, null, 2));
                  } catch (err) {
                    setStreamError(err instanceof Error ? err.message : 'SSE inspection failed');
                  } finally {
                    setStreamBusy(false);
                  }
                }}
              >
                Inspect SSE Stream
              </Button>
            </div>

            <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--pp-text)]">
                  Live Persistent WebSocket {wsConnected ? '(Connected)' : '(Disconnected)'}
                </span>
                <div className="flex items-center gap-1.5">
                  {!wsConnected ? (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!req.urlTemplate.trim()}
                      onClick={() => {
                        setStreamError(null);
                        try {
                          const ws = new WebSocket(req.urlTemplate);
                          ws.onopen = () => {
                            setWsConnected(true);
                            setWsLiveLog((prev) => [...prev, `[open] ${req.urlTemplate}`]);
                          };
                          ws.onmessage = (ev) => {
                            setWsLiveLog((prev) => [...prev, `[recv] ${String(ev.data)}`]);
                          };
                          ws.onclose = (ev) => {
                            setWsConnected(false);
                            setWsLiveLog((prev) => [...prev, `[close] code=${ev.code}`]);
                          };
                          ws.onerror = () => setStreamError('WebSocket connection error');
                          wsLiveRef.current = ws;
                        } catch (err) {
                          setStreamError(err instanceof Error ? err.message : 'Invalid WebSocket URL');
                        }
                      }}
                    >
                      Connect WS
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        wsLiveRef.current?.close();
                        wsLiveRef.current = null;
                        setWsConnected(false);
                      }}
                    >
                      Disconnect
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={wsLiveInput}
                  onChange={(e) => setWsLiveInput(e.target.value)}
                  placeholder="Message to send..."
                  className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[11px] text-[var(--pp-text)]"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!wsConnected || !wsLiveInput}
                  onClick={() => {
                    wsLiveRef.current?.send(wsLiveInput);
                    setWsLiveLog((prev) => [...prev, `[sent] ${wsLiveInput}`]);
                  }}
                >
                  Send WS
                </Button>
              </div>
              {wsLiveLog.length > 0 ? (
                <pre className="max-h-36 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text)]">
                  {wsLiveLog.join('\n')}
                </pre>
              ) : null}
            </div>
            {streamError ? (
              <div role="alert" className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-rose-400">
                {streamError}
              </div>
            ) : null}
            {streamResult ? (
              <pre className="max-h-64 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 font-mono text-[11px] text-[var(--pp-text)]">
                {streamResult}
              </pre>
            ) : null}

            <div className="space-y-2 border-t border-[var(--pp-border)] pt-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--pp-text)]">gRPC .proto Schema Inspector</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={streamBusy || !protoInput.trim()}
                  onClick={async () => {
                    setStreamBusy(true);
                    setStreamError(null);
                    try {
                      const parsed = await postpeckerApi.parseGrpcProto(protoInput);
                      setProtoResult(JSON.stringify(parsed, null, 2));
                      const firstSvc = parsed.services[0];
                      if (firstSvc) {
                        setGrpcService(parsed.packageName && parsed.packageName !== 'default' ? `${parsed.packageName}.${firstSvc.name}` : firstSvc.name);
                        if (firstSvc.methods[0]) setGrpcMethod(firstSvc.methods[0].name);
                      }
                    } catch (err) {
                      setStreamError(err instanceof Error ? err.message : 'gRPC proto parse failed');
                    } finally {
                      setStreamBusy(false);
                    }
                  }}
                >
                  Parse .proto
                </Button>
              </div>
              <textarea
                rows={5}
                aria-label="gRPC proto schema"
                value={protoInput}
                onChange={(e) => setProtoInput(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
              />
              {protoResult ? (
                <pre className="max-h-56 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 font-mono text-[11px] text-[var(--pp-text)]">
                  {protoResult}
                </pre>
              ) : null}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <input
                  type="text"
                  placeholder="Service (e.g. Greeter)"
                  value={grpcService}
                  onChange={(e) => setGrpcService(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[11px] text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Method (e.g. SayHello)"
                  value={grpcMethod}
                  onChange={(e) => setGrpcMethod(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[11px] text-[var(--pp-text)]"
                />
              </div>
              <textarea
                rows={3}
                aria-label="gRPC unary payload"
                placeholder='{"name":"world"}'
                value={grpcPayload}
                onChange={(e) => setGrpcPayload(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
              />
              <Button
                size="sm"
                variant="primary"
                disabled={streamBusy || !req.urlTemplate.trim() || !grpcService.trim() || !grpcMethod.trim()}
                onClick={async () => {
                  setStreamBusy(true);
                  setStreamError(null);
                  try {
                    const res = await postpeckerApi.invokeGrpcUnary({
                      url: req.urlTemplate,
                      service: grpcService,
                      method: grpcMethod,
                      payload: grpcPayload,
                    });
                    setStreamResult(JSON.stringify(res, null, 2));
                  } catch (err) {
                    setStreamError(err instanceof Error ? err.message : 'gRPC unary call failed');
                  } finally {
                    setStreamBusy(false);
                  }
                }}
              >
                Invoke gRPC Unary RPC
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {codeModalOpen ? (
        <div
          role="dialog"
          aria-label="Code snippet generator"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-[var(--pp-text)]">Code Snippet</h2>
                <select
                  aria-label="Snippet language"
                  value={codeLang}
                  onChange={(e) => setCodeLang(e.target.value as SnippetLanguage)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-xs text-[var(--pp-text)]"
                >
                  <option value="curl">cURL</option>
                  <option value="fetch">JavaScript (fetch)</option>
                  <option value="axios">Node.js (axios)</option>
                  <option value="python">Python (requests)</option>
                  <option value="go">Go (net/http)</option>
                  <option value="ruby">Ruby (net/http)</option>
                </select>
                <label className="flex items-center gap-1.5 text-xs text-[var(--pp-text-muted)]">
                  <input
                    type="checkbox"
                    checked={snippetIncludeSecrets}
                    onChange={(e) => setSnippetIncludeSecrets(e.target.checked)}
                  />
                  Reveal secrets
                </label>
              </div>
              <button
                type="button"
                aria-label="Close code snippet"
                onClick={() => setCodeModalOpen(false)}
                className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {(() => {
                const activeCol = collections.find((c) => c.id === req.collectionId);
                const resolved = resolveUrlPreview(
                  req.urlTemplate,
                  activeEnv?.variables ?? [],
                  activeCol?.variables ?? [],
                  pathVarsByRequestId[req.id] ?? {},
                ).resolvedUrl;
                const snippet = generateCodeSnippet(codeLang, req, resolved, {
                  envVars: activeEnv?.variables ?? [],
                  colVars: activeCol?.variables ?? [],
                  includeSecrets: snippetIncludeSecrets,
                });
                return (
                  <div className="space-y-3">
                    <pre className="overflow-x-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 font-mono text-xs text-[var(--pp-text)]">
                      {snippet}
                    </pre>
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          navigator.clipboard?.writeText(snippet);
                        }}
                      >
                        Copy Snippet
                      </Button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
