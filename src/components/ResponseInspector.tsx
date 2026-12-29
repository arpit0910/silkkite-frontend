import { HttpResponseNotice, RequestErrorState } from './RequestErrorState.js';
import { buildDebugBundle } from '../api/debug-bundle.js';
import { RegressionTestBuilder } from './RegressionTestBuilder.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, StatusState } from '../ui/index.js';
import { MoreHorizontal, BookmarkPlus, ChevronDown, ChevronsDownUp, ChevronsUpDown, ChevronUp, Copy, Download, Pencil, Search, Sparkles, Trash2, Wand2, WrapText, X } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { templatizeJsonAsFakerMock } from '../api/diff.js';
import { useAppStore } from '../store/useAppStore.js';
import { uiAlert, uiConfirm, uiPrompt } from './DialogModal.js';
import { JsonTreeViewer } from './JsonTreeViewer.js';
import { ResponseComparison } from './ResponseComparison.js';
import { extractJsonPathText, formatJsonText } from '../tools/json-text.js';

const MAX_INLINE_PREVIEW_CHARS = 250_000;

function inferSimpleSchema(val: unknown): Record<string, unknown> {
  if (val === null) return { type: 'null' };
  if (Array.isArray(val)) {
    return val.length > 0 ? { type: 'array', items: inferSimpleSchema(val[0]) } : { type: 'array' };
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [k, v] of entries) {
      properties[k] = inferSimpleSchema(v);
      required.push(k);
    }
    return { type: 'object', properties, required };
  }
  if (typeof val === 'number') return { type: Number.isInteger(val) ? 'integer' : 'number' };
  return { type: typeof val };
}

export function generatePmTestsFromResponse(statusCode: number, bodyText: string | null): string {
  const lines = [
    `pm.test("Status code is ${statusCode}", function () {`,
    `  pm.response.to.have.status(${statusCode});`,
    `});`,
    ``,
    `pm.test("Response time is below 2000ms", function () {`,
    `  pm.expect(pm.response.responseTime).to.be.below(2000);`,
    `});`,
  ];
  if (bodyText) {
    try {
      const parsed: unknown = JSON.parse(bodyText);
      const schema = inferSimpleSchema(parsed);
      lines.push(
        ``,
        `pm.test("Response matches JSON schema", function () {`,
        `  const schema = ${JSON.stringify(schema, null, 2).replace(/\n/g, '\n  ')};`,
        `  pm.expect(tv4.validate(pm.response.json(), schema)).to.be.true;`,
        `});`,
      );
    } catch {
      // Non-JSON response: keep status & latency tests
    }
  }
  return lines.join('\n');
}

function toPascalCase(key: string): string {
  const cleaned = key.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  if (!cleaned) return 'Field';
  const out = cleaned
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return /^[0-9]/.test(out) ? `F${out}` : out;
}

export function generateTypesFromJson(
  rawJson: string | null,
  lang: 'typescript' | 'zod' | 'pydantic' | 'go',
): string {
  if (!rawJson) return '// Empty response body';
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return '// Response body is not valid JSON';
  }

  const tsType = (val: unknown, indent = 2): string => {
    if (val === null) return 'null';
    if (Array.isArray(val)) return val.length > 0 ? `${tsType(val[0], indent)}[]` : 'unknown[]';
    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      if (entries.length === 0) return 'Record<string, unknown>';
      const pad = ' '.repeat(indent);
      const closePad = ' '.repeat(Math.max(0, indent - 2));
      return `{\n${entries
        .map(([k, v]) => `${pad}${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${tsType(v, indent + 2)};`)
        .join('\n')}\n${closePad}}`;
    }
    return typeof val;
  };

  const zodType = (val: unknown, indent = 2): string => {
    if (val === null) return 'z.null()';
    if (Array.isArray(val)) return `z.array(${val.length > 0 ? zodType(val[0], indent) : 'z.unknown()'})`;
    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      const pad = ' '.repeat(indent);
      const closePad = ' '.repeat(Math.max(0, indent - 2));
      return `z.object({\n${entries
        .map(([k, v]) => `${pad}${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${zodType(v, indent + 2)},`)
        .join('\n')}\n${closePad}})`;
    }
    if (typeof val === 'number') return 'z.number()';
    if (typeof val === 'boolean') return 'z.boolean()';
    if (typeof val === 'string') return 'z.string()';
    return 'z.unknown()';
  };

  if (lang === 'typescript') {
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return `export interface ResponseRoot ${tsType(parsed)}`;
    }
    return `export type ResponseRoot = ${tsType(parsed)};`;
  }

  if (lang === 'zod') {
    return `import { z } from "zod";\n\nexport const ResponseSchema = ${zodType(parsed)};`;
  }

  if (lang === 'pydantic') {
    const pyType = (val: unknown): string => {
      if (val === null) return 'None';
      if (Array.isArray(val)) return `list[${val.length > 0 ? pyType(val[0]) : 'Any'}]`;
      if (typeof val === 'object') return 'dict[str, Any]';
      if (typeof val === 'number') return Number.isInteger(val) ? 'int' : 'float';
      if (typeof val === 'boolean') return 'bool';
      if (typeof val === 'string') return 'str';
      return 'Any';
    };
    const obj = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof obj !== 'object' || obj === null) {
      return `from typing import Any\n\nResponseType = ${pyType(parsed)}`;
    }
    const fields = Object.entries(obj as Record<string, unknown>)
      .map(([k, v]) => `    ${k.replace(/[^a-zA-Z0-9_]/g, '_')}: ${pyType(v)}`)
      .join('\n');
    return `from typing import Any\nfrom pydantic import BaseModel\n\nclass ResponseModel(BaseModel):\n${fields || '    pass'}`;
  }

  // Go
  const goType = (val: unknown): string => {
    if (val === null) return 'any';
    if (Array.isArray(val)) return `[]${val.length > 0 ? goType(val[0]) : 'any'}`;
    if (typeof val === 'object') return 'map[string]any';
    if (typeof val === 'number') return Number.isInteger(val) ? 'int64' : 'float64';
    if (typeof val === 'boolean') return 'bool';
    if (typeof val === 'string') return 'string';
    return 'any';
  };
  const goObj = Array.isArray(parsed) ? parsed[0] : parsed;
  if (typeof goObj !== 'object' || goObj === null) {
    return `type ResponseRoot = ${goType(parsed)}`;
  }
  const goFields = Object.entries(goObj as Record<string, unknown>)
    .map(([k, v]) => `\t${toPascalCase(k)} ${goType(v)} \`json:"${k}"\``)
    .join('\n');
  return `type ResponseRoot struct {\n${goFields}\n}`;
}

export function formatResponseBody(
  raw: string | null,
  contentType: string | null,
  mode: 'pretty' | 'raw',
  showFull = false,
): { text: string; invalidJson: boolean; previewTruncated: boolean } {
  if (!raw) return { text: '', invalidJson: false, previewTruncated: false };
  const previewTruncated = !showFull && raw.length > MAX_INLINE_PREVIEW_CHARS;
  const source = previewTruncated ? raw.slice(0, MAX_INLINE_PREVIEW_CHARS) : raw;
  if (mode === 'pretty' && contentType?.toLowerCase().includes('json')) {
    try {
      return {
        text: formatJsonText(source),
        invalidJson: false,
        previewTruncated,
      };
    } catch {
      return { text: source, invalidJson: !previewTruncated, previewTruncated };
    }
  }
  return { text: source, invalidJson: false, previewTruncated };
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function extractJsonPathValue(obj: unknown, path: string): { found: boolean; value: unknown } {
  const parts = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      return { found: false, value: undefined };
    }
    if (Array.isArray(cur)) {
      const idx = Number(part);
      if (Number.isNaN(idx) || idx < 0 || idx >= cur.length) return { found: false, value: undefined };
      cur = cur[idx];
    } else {
      if (!Object.hasOwn(cur, part)) return { found: false, value: undefined };
      cur = (cur as Record<string, unknown>)[part];
    }
  }
  return { found: true, value: cur };
}

export function validateResponseContract(
  res: { statusCode: number | null; contentType: string | null; bodyText: string | null },
  contract: { expectedStatus?: number; expectedContentType?: string; schemaJson?: string },
): { status: 'passed' | 'failed' | 'skipped'; issues: Array<{ path: string; message: string }> } {
  const issues: Array<{ path: string; message: string }> = [];
  if (contract.expectedStatus && res.statusCode !== contract.expectedStatus) {
    issues.push({
      path: 'status',
      message: `Expected status ${contract.expectedStatus}, got ${res.statusCode ?? 'none'}`,
    });
  }
  if (
    contract.expectedContentType &&
    !(res.contentType ?? '').toLowerCase().includes(contract.expectedContentType.toLowerCase())
  ) {
    issues.push({
      path: 'contentType',
      message: `Expected content-type "${contract.expectedContentType}", got "${res.contentType ?? 'none'}"`,
    });
  }
  const schemaText = contract.schemaJson?.trim();
  if (!schemaText) {
    if (issues.length === 0 && !contract.expectedStatus && !contract.expectedContentType) {
      return { status: 'skipped', issues: [{ path: 'schema', message: 'No contract schema configured.' }] };
    }
    return { status: issues.length === 0 ? 'passed' : 'failed', issues };
  }
  let schema: Record<string, unknown>;
  try {
    schema = JSON.parse(schemaText) as Record<string, unknown>;
  } catch {
    return { status: 'failed', issues: [{ path: 'schema', message: 'Contract schema is not valid JSON' }] };
  }
  let body: unknown;
  try {
    body = JSON.parse(res.bodyText ?? '');
  } catch {
    return { status: 'failed', issues: [{ path: 'body', message: 'Response body is not valid JSON' }] };
  }
  const checkNode = (val: unknown, sch: Record<string, unknown>, path: string) => {
    if (sch.type === 'object') {
      if (!val || typeof val !== 'object' || Array.isArray(val)) {
        issues.push({ path, message: `Expected object, got ${Array.isArray(val) ? 'array' : typeof val}` });
        return;
      }
      const rec = val as Record<string, unknown>;
      for (const reqKey of Array.isArray(sch.required) ? (sch.required as string[]) : []) {
        if (!(reqKey in rec)) issues.push({ path: `${path}.${reqKey}`, message: `Missing required field "${reqKey}"` });
      }
      const props = (sch.properties ?? {}) as Record<string, Record<string, unknown>>;
      for (const [k, propSchema] of Object.entries(props)) {
        if (k in rec) checkNode(rec[k], propSchema, `${path}.${k}`);
      }
    } else if (sch.type === 'array') {
      if (!Array.isArray(val)) {
        issues.push({ path, message: `Expected array, got ${typeof val}` });
        return;
      }
      if (val.length > 0 && sch.items && typeof sch.items === 'object') {
        checkNode(val[0], sch.items as Record<string, unknown>, `${path}[0]`);
      }
    } else if (sch.type === 'integer') {
      if (typeof val !== 'number' || !Number.isInteger(val)) {
        issues.push({ path, message: `Expected integer, got ${typeof val}` });
      }
    } else if (typeof sch.type === 'string' && typeof val !== sch.type) {
      issues.push({ path, message: `Expected ${sch.type}, got ${val === null ? 'null' : typeof val}` });
    }
  };
  checkNode(body, schema, '$');
  return { status: issues.length === 0 ? 'passed' : 'failed', issues };
}

export function ResponseInspector({ width, heightPx, onDebug }: { width?: number | string; heightPx?: number; onDebug?: () => void } = {}) {
  const queryClient = useQueryClient();
  const { sessionToken, activeWorkspaceId, activeTabId, activeCollectionTabId, activeEnvironmentId, openTabs, responsesByRequestId, isSendingByRequestId, updateActiveDraft } = useAppStore();
  const [tab, setTab] = useState<'body' | 'headers' | 'cookies' | 'tests' | 'console' | 'visualize' | 'examples' | 'diff' | 'types' | 'contract' | 'security' | 'promote'>('body');
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findMatchIdx, setFindMatchIdx] = useState(0);
  const inspectorRef = useRef<HTMLElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const activeMarkRef = useRef<HTMLElement | null>(null);
  const [bodyView, setBodyView] = useState<'pretty' | 'raw' | 'preview'>('pretty');
  const [wrapLines, setWrapLines] = useState(true);
  const [indentSize, setIndentSize] = useState<2 | 4>(2);
  const [collapseTrigger, setCollapseTrigger] = useState<{ version: number; collapsed: boolean }>({ version: 0, collapsed: false });
  const [typeLang, setTypeLang] = useState<'typescript' | 'zod' | 'pydantic' | 'go'>('typescript');
  const [generatedNote, setGeneratedNote] = useState<string | null>(null);
  const [jsonFilter, setJsonFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [showFullLargeBody, setShowFullLargeBody] = useState(false);
  const [contractStatus, setContractStatus] = useState('200');
  const [contractType, setContractType] = useState('application/json');
  const [contractSchema, setContractSchema] = useState('');
  const [promoteSource, setPromoteSource] = useState<'json' | 'header'>('json');
  const [promotePath, setPromotePath] = useState('id');
  const [promoteTarget, setPromoteTarget] = useState<'environment' | 'collection'>('environment');
  const [promoteVarName, setPromoteVarName] = useState('');
  const [promoteSecret, setPromoteSecret] = useState(false);
  const [promoteNote, setPromoteNote] = useState<string | null>(null);

  const historyQuery = useQuery({
    queryKey: ['history', activeWorkspaceId, sessionToken],
    queryFn: () => postpeckerApi.listHistory(activeWorkspaceId),
    enabled: Boolean(activeWorkspaceId && sessionToken),
  });

  const examplesQuery = useQuery({
    queryKey: ['examples', activeTabId, sessionToken],
    queryFn: () => postpeckerApi.listExamples(activeTabId!),
    enabled: Boolean(activeTabId && sessionToken),
  });

  const saveExampleMutation = useMutation({
    mutationFn: (payload: {
      workspaceId: string;
      requestId: string;
      name: string;
      statusCode: number;
      headers: Array<{ name: string; value: string }>;
      bodyText: string | null;
    }) => postpeckerApi.saveExample(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['examples', activeTabId, sessionToken] });
      queryClient.invalidateQueries({ queryKey: ['workspace-tree'] });
      setTab('examples');
    },
    onError: (err) => {
      void uiAlert(err instanceof Error ? err.message : 'Failed to save example', 'Save Example Failed');
    },
  });

  const isSending = activeTabId ? Boolean(isSendingByRequestId[activeTabId]) : false;
  const res = activeTabId ? responsesByRequestId[activeTabId] : undefined;

  const formatted = res
    ? formatResponseBody(res.bodyText, res.contentType, bodyView === 'raw' ? 'raw' : 'pretty', showFullLargeBody)
    : { text: '', invalidJson: false, previewTruncated: false };

  const isHtml = Boolean(res?.contentType?.toLowerCase().includes('html'));
  const hasDownloadable = Boolean(res && (res.bodyText !== null || res.bodyBase64));

  const findMatches = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!findOpen || !q || !formatted.text) return { total: 0, lineMatchOffsets: [] as number[] };
    const lines = formatted.text.split('\n');
    const lineMatchOffsets: number[] = [];
    let total = 0;
    for (const line of lines) {
      lineMatchOffsets.push(total);
      const lower = line.toLowerCase();
      let pos = 0;
      while ((pos = lower.indexOf(q, pos)) !== -1) {
        total += 1;
        pos += q.length;
      }
    }
    return { total, lineMatchOffsets };
  }, [findOpen, findQuery, formatted.text]);

  useEffect(() => {
    setFindMatchIdx(0);
  }, [findQuery, activeTabId, res?.runId]);

  useEffect(() => {
    if (findOpen && activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [findMatchIdx, findOpen, findQuery]);

  if (!activeTabId || activeCollectionTabId) return null;

  const copyText = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setGeneratedNote('Copied to clipboard.'); }
    catch { void uiAlert('Clipboard access is unavailable. Select and copy the response text manually.', 'Could not copy'); }
  };

  const handleDownload = () => {
    if (!res) return;
    const blob =
      res.bodyText !== null
        ? new Blob([res.bodyText], { type: res.contentType ?? 'text/plain' })
        : new Blob([base64ToUint8Array(res.bodyBase64 ?? '')], {
            type: res.contentType ?? 'application/octet-stream',
          });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `response-${res.runId}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      ref={inspectorRef}
      tabIndex={-1}
      aria-label="Response inspector"
      style={width !== undefined
        ? { width, maxWidth: 'calc(100% - 446px)', height: '100%' }
        : { height: heightPx, maxHeight: 'calc(100% - 186px)' }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && tab === 'body' && res?.bodyText !== null) {
          e.preventDefault();
          setFindOpen(true);
          requestAnimationFrame(() => findInputRef.current?.focus());
        } else if (e.key === 'Escape' && findOpen) {
          setFindOpen(false);
        }
      }}
      className="response-inspector flex h-72 min-w-0 shrink-0 flex-col border-t border-[var(--pp-border)] bg-[var(--pp-surface)] focus:outline-none"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--pp-border)] px-4 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          <h2 className="m-0 text-[13px] font-semibold">Response</h2>
          {res ? <>
            <Badge tone={res.status === 'cancelled' ? 'neutral' : res.statusCode && res.statusCode < 300 ? 'success' : res.statusCode && res.statusCode < 400 ? 'warning' : 'danger'}>{res.statusCode ? `${res.statusCode} ${res.statusText}` : res.status === 'cancelled' ? 'Cancelled' : 'Failed'}</Badge>
            <span className="tabular-nums text-[var(--pp-text-muted)]" title={res.timings.ttfbMs !== null ? `Time to first byte: ${res.timings.ttfbMs.toFixed(1)} ms` : 'Total request duration'}>{res.timings.totalMs.toFixed(0)} ms</span>
            <span className="tabular-nums text-[var(--pp-text-muted)]">{res.byteCount < 1024 ? `${res.byteCount} B` : res.byteCount < 1_048_576 ? `${(res.byteCount / 1024).toFixed(1)} KB` : `${(res.byteCount / 1_048_576).toFixed(1)} MB`}</span>
            {res.truncated ? <Badge tone="warning">Truncated</Badge> : null}
            {formatted.invalidJson ? <Badge tone="warning">Invalid JSON</Badge> : null}
          </> : <span className="text-[var(--pp-text-muted)]">Ready when you are</span>}
        </div>
        {res ? <details data-popup className="relative shrink-0">
          <summary aria-label="Response actions" className="flex cursor-pointer list-none items-center gap-1 rounded-md px-2 py-1 text-xs text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"><MoreHorizontal size={18} /><span className="hidden sm:inline">Actions</span></summary>
          <div className="response-action-menu absolute right-0 top-full z-40 mt-2 grid w-64 gap-1 rounded-lg bg-[var(--pp-surface)] p-2 text-xs">
            {res.bodyText ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void copyText(res.bodyText ?? '')}
              >
                <Copy className="h-3 w-3" /> Copy
              </Button>
            ) : null}
            {hasDownloadable ? (
              <Button size="sm" variant="ghost" onClick={handleDownload}>
                <Download className="h-3 w-3" /> Save
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => {
              const url = URL.createObjectURL(new Blob([JSON.stringify(buildDebugBundle(res), null, 2)], { type: 'application/json' }));
              const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'silkkite-debug.json'; anchor.click(); URL.revokeObjectURL(url);
              setGeneratedNote('Debug summary downloaded. URLs, headers, bodies, cookies, console and error text are excluded.');
            }}><Download className="h-3 w-3" />Export debug summary</Button>
            {res.statusCode ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={saveExampleMutation.isPending}
                onClick={async () => {
                  const name = await uiPrompt('Save Response Example', {
                    defaultValue: `${res.statusCode} Response`,
                    placeholder: 'Example name',
                  });
                  if (name?.trim()) {
                    saveExampleMutation.mutate({
                      workspaceId: activeWorkspaceId,
                      requestId: activeTabId,
                      name: name.trim(),
                      statusCode: res.statusCode!,
                      headers: res.headers,
                      bodyText: res.bodyText,
                    });
                  }
                }}
              >
                <BookmarkPlus className="h-3 w-3" /> Save Example
              </Button>
            ) : null}
            {res.statusCode && res.bodyText !== null ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={saveExampleMutation.isPending}
                title="Generate a dynamic Faker mock example from this response"
                onClick={() => {
                  const mockBody = templatizeJsonAsFakerMock(res.bodyText ?? '');
                  saveExampleMutation.mutate({
                    workspaceId: activeWorkspaceId,
                    requestId: activeTabId,
                    name: `Faker Mock (${res.statusCode})`,
                    statusCode: res.statusCode!,
                    headers: res.headers,
                    bodyText: mockBody,
                  });
                  const activeTab = openTabs.find((t) => t.id === activeTabId);
                  let mockPath = '/mock';
                  try {
                    mockPath = new URL(
                      (activeTab?.draft.urlTemplate ?? '').replace(/\{\{[^}]+\}\}/g, 'http://mock.local'),
                    ).pathname;
                  } catch {
                    mockPath = '/mock';
                  }
                  setGeneratedNote(`Faker mock saved! Endpoint: /api/v1/mock/${activeWorkspaceId}${mockPath}`);
                }}
              >
                <Wand2 className="h-3 w-3" /> Generate Mock
              </Button>
            ) : null}
            {res.statusCode ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const generated = generatePmTestsFromResponse(res.statusCode!, res.bodyText);
                  useAppStore.getState().updateActiveDraft((prev) => ({
                    ...prev,
                    scripts: {
                      ...prev.scripts,
                      postResponse: {
                        ...prev.scripts.postResponse,
                        code: prev.scripts.postResponse.code.trim()
                          ? `${prev.scripts.postResponse.code.trimEnd()}\n\n${generated}`
                          : generated,
                        approved: true,
                      },
                    },
                  }));
                  setGeneratedNote('Added pm.test suite to Post-Response script');
                }}
              >
                <Sparkles className="h-3 w-3" /> Generate pm.test
              </Button>
            ) : null}
            {(() => {
              const latencies = (historyQuery.data?.items ?? [])
                .filter((h) => h.requestId === activeTabId && h.timings.totalMs > 0)
                .map((h) => h.timings.totalMs)
                .sort((a, b) => a - b);
              if (latencies.length === 0) return null;
              const min = latencies[0]!;
              const avg = latencies.reduce((acc, v) => acc + v, 0) / latencies.length;
              const p95 = latencies[Math.min(latencies.length - 1, Math.floor(0.95 * (latencies.length - 1)))]!;
              return (
                <span
                  className="flex flex-wrap items-center gap-1 border-t border-[var(--pp-border)] p-2 text-xs text-[var(--pp-text-muted)]"
                  title={`Based on ${latencies.length} historical runs`}
                >
                  <span className="font-semibold">Trend (n={latencies.length}):</span>
                  <span className="text-[var(--pp-success)]">min {min.toFixed(0)}</span>
                  <span className="opacity-50">·</span>
                  <span className="text-[var(--pp-text-muted)]">avg {avg.toFixed(0)}</span>
                  <span className="opacity-50">·</span>
                  <span className="text-[var(--pp-warning)]">p95 {p95.toFixed(0)} ms</span>
                </span>
              );
            })()}
          </div>
        </details> : null}
      </div>
        <div className="editor-tabs flex min-w-0 shrink-0 items-center gap-5 overflow-x-auto whitespace-nowrap border-b border-[var(--pp-border)] px-4 text-[13px]">
          {(['body', 'headers', 'cookies', 'tests', 'console', 'visualize', 'examples', 'diff', 'types', 'contract', 'security', 'promote'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`shrink-0 border-b-2 py-2 capitalize transition-colors ${
                tab === t
                  ? 'border-[var(--pp-accent)] font-semibold text-[var(--pp-text)]'
                  : 'border-transparent text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
              }`}
            >
              {t}
              {t === 'headers' && res ? ` (${res.headers.length})` : ''}
              {t === 'cookies' && res ? ` (${res.cookies.length})` : ''}
              {t === 'tests' && res ? ` (${res.assertions.length})` : ''}
              {t === 'console' && res ? ` (${res.consoleOutput.length})` : ''}
              {t === 'examples' && examplesQuery.data ? ` (${examplesQuery.data.items.length})` : ''}
            </button>
          ))}
        </div>
      {res && tab === 'body' && res.bodyText !== null ? <div className="response-view-tools flex min-w-0 shrink-0 flex-wrap items-center gap-2 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-4 py-2 text-xs">
            {tab === 'body' && res.bodyText !== null ? (
              <div className="flex shrink-0 items-center gap-1.5">
                <div className="flex items-center rounded border border-[var(--pp-border)] p-0.5">
                  {(['pretty', 'raw', ...(isHtml ? (['preview'] as const) : [])] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setBodyView(mode)}
                      aria-pressed={bodyView === mode}
                      className={`rounded-md px-2.5 py-1 capitalize ${
                        bodyView === mode
                          ? 'bg-[var(--sk-selected)] font-medium text-[var(--pp-accent)]'
                          : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {res.contentType?.toLowerCase().includes('json') && <Button size="sm" variant="ghost" onClick={() => window.dispatchEvent(new CustomEvent('silkkite:json-tool', { detail: res.bodyText ?? '' }))}>Open in JSON tools</Button>}
                {bodyView === 'pretty' && res.contentType?.toLowerCase().includes('json') && !formatted.invalidJson ? (
                  <details data-popup className="relative shrink-0">
                    <summary aria-label="JSON structure options" className="flex cursor-pointer list-none items-center rounded-md border border-[var(--pp-border)] px-2 py-1 text-[var(--pp-text-muted)]"><MoreHorizontal size={16} /></summary>
                    <div className="response-action-menu absolute left-0 top-full z-40 mt-2 grid w-52 gap-1 rounded-lg bg-[var(--pp-surface)] p-2">
                    <button
                      type="button"
                      title="Collapse nested objects"
                      onClick={() => setCollapseTrigger((prev) => ({ version: prev.version + 1, collapsed: true }))}
                      className="inline-flex items-center gap-1 rounded border border-[var(--pp-border)] px-2 py-0.5 text-xs text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
                    >
                      <ChevronsDownUp className="h-3 w-3" /> Collapse
                    </button>
                    <button
                      type="button"
                      title="Expand all objects"
                      onClick={() => setCollapseTrigger((prev) => ({ version: prev.version + 1, collapsed: false }))}
                      className="inline-flex items-center gap-1 rounded border border-[var(--pp-border)] px-2 py-0.5 text-xs text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
                    >
                      <ChevronsUpDown className="h-3 w-3" /> Expand
                    </button>
                    <button
                      type="button"
                      title="Toggle 2-space / 4-space indent alignment"
                      onClick={() => setIndentSize((prev) => (prev === 2 ? 4 : 2))}
                      className="rounded border border-[var(--pp-border)] px-2 py-0.5 font-mono text-xs text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
                    >
                      {indentSize}sp
                    </button>
                    </div>
                  </details>
                ) : null}
                {bodyView !== 'preview' ? (
                  <>
                    <button
                      type="button"
                      title="Toggle line wrapping"
                      onClick={() => setWrapLines((prev) => !prev)}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                        wrapLines
                          ? 'border-[var(--pp-accent)]/50 bg-[var(--pp-accent)]/10 text-[var(--pp-text)]'
                          : 'border-[var(--pp-border)] text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
                      }`}
                    >
                      <WrapText className="h-3 w-3" /> Wrap
                    </button>
                    <button
                      type="button"
                      title="Find in response (Ctrl+F)"
                      onClick={() => {
                        setFindOpen((prev) => !prev);
                        requestAnimationFrame(() => findInputRef.current?.focus());
                      }}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                        findOpen
                          ? 'border-[var(--pp-accent)]/50 bg-[var(--pp-accent)]/10 text-[var(--pp-text)]'
                          : 'border-[var(--pp-border)] text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
                      }`}
                    >
                      <Search className="h-3 w-3" /> Find
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
        {res.contentType?.toLowerCase().includes('json') ? <button type="button" aria-label="Filter JSON" aria-pressed={filterOpen} onClick={() => setFilterOpen(value => !value)} className="shrink-0 rounded border border-[var(--pp-border)] px-2 py-1 text-[var(--pp-text-muted)]">Filter</button> : null}
      </div> : null}
      {generatedNote ? <p role="status" className="m-0 shrink-0 border-b border-[var(--pp-border)] px-4 py-2 text-xs text-[var(--pp-success)]">{generatedNote}</p> : null}

      <div className="min-h-0 flex-1 overflow-auto bg-[var(--sk-code-surface)] p-4">
        {!isSending && res && onDebug && (res.error || (res.statusCode ?? 0) >= 400 || res.assertions.some(assertion => !assertion.passed)) ? <div className="mb-3"><Button size="sm" variant="secondary" onClick={onDebug}><Sparkles size={14} /> Debug this request</Button></div> : null}
        {!isSending && res && !res.error && res.statusCode !== null && res.statusCode >= 400 ? <HttpResponseNotice status={res.statusCode} /> : null}
        {isSending ? (
          <StatusState kind="loading" title="Executing request…" />
        ) : !res ? (
          <StatusState
            kind="empty"
            title="No response yet"
            description="Press Send to execute this request and inspect status, headers, cookies, and body."
          />
        ) : res.error ? (
          <RequestErrorState result={res} targetUrl={openTabs.find((tab) => tab.id === activeTabId)?.draft.urlTemplate ?? ''} />
        ) : tab === 'body' ? (
          res.bodyText === null && res.bodyBase64 ? (
            <div className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 text-xs text-[var(--pp-text-muted)]">
              <span>Binary response ({res.byteCount} bytes, {res.contentType ?? 'application/octet-stream'}).</span>
              <Button size="sm" variant="secondary" onClick={handleDownload}>
                <Download className="h-3 w-3" /> Download binary
              </Button>
            </div>
          ) : bodyView === 'preview' && isHtml ? (
            <iframe
              title="Sandboxed HTML response preview"
              sandbox=""
              srcDoc={res.bodyText ?? ''}
              className="h-full w-full rounded border border-[var(--pp-border)] bg-white"
            />
          ) : (
            <div className="space-y-2">
              {formatted.previewTruncated ? (
                <div className="flex items-center justify-between rounded border border-[var(--pp-warning)]/30 bg-[var(--pp-warning-bg)] px-3 py-1.5 text-xs text-[var(--pp-warning)]">
                  <span>Large response truncated for UI responsiveness ({res.bodyText?.length ?? 0} chars).</span>
                  <Button size="sm" variant="ghost" onClick={() => setShowFullLargeBody(true)}>
                    Render full body
                  </Button>
                </div>
              ) : null}
              {(filterOpen || jsonFilter) && res.contentType?.toLowerCase().includes('json') && res.bodyText ? (
                <input
                  type="search"
                  aria-label="Filter JSON path"
                  placeholder="Filter JSON path (e.g. data.items[0].name)"
                  value={jsonFilter}
                  onChange={(e) => setJsonFilter(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1 font-mono text-xs text-[var(--pp-text)]"
                />
              ) : null}
              {findOpen ? (
                <div className="flex items-center gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1 text-xs">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[var(--pp-text-muted)]" />
                  <input
                    ref={findInputRef}
                    type="text"
                    aria-label="Find in response"
                    placeholder="Find in response (Enter for next, Shift+Enter for prev)…"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && findMatches.total > 0) {
                        e.preventDefault();
                        setFindMatchIdx((i) =>
                          e.shiftKey
                            ? (i - 1 + findMatches.total) % findMatches.total
                            : (i + 1) % findMatches.total,
                        );
                      } else if (e.key === 'Escape') {
                        setFindOpen(false);
                      }
                    }}
                    className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] focus:outline-none"
                  />
                  <span className="font-mono text-xs text-[var(--pp-text-muted)] tabular-nums">
                    {findQuery.trim()
                      ? findMatches.total > 0
                        ? `${(findMatchIdx % findMatches.total) + 1} / ${findMatches.total}`
                        : '0 matches'
                      : ''}
                  </span>
                  <button
                    type="button"
                    aria-label="Previous match"
                    disabled={findMatches.total === 0}
                    onClick={() => setFindMatchIdx((i) => (i - 1 + findMatches.total) % findMatches.total)}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)] disabled:opacity-40"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next match"
                    disabled={findMatches.total === 0}
                    onClick={() => setFindMatchIdx((i) => (i + 1) % findMatches.total)}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)] disabled:opacity-40"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Close find bar"
                    onClick={() => setFindOpen(false)}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
              {(() => {
                if (
                  !(findOpen && findQuery.trim()) &&
                  bodyView === 'pretty' &&
                  res.contentType?.toLowerCase().includes('json') &&
                  !formatted.invalidJson &&
                  res.bodyText &&
                  (!formatted.previewTruncated || showFullLargeBody)
                ) {
                  try {
                    let source = res.bodyText;
                    if (jsonFilter.trim()) {
                      const extracted = extractJsonPathText(source, jsonFilter.trim(), true);
                      if (!extracted.found) {
                        return (
                          <pre className="m-0 rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 font-mono text-xs text-[var(--pp-warning)]">
                            {`// Path "${jsonFilter.trim()}" not found`}
                          </pre>
                        );
                      }
                      source = extracted.value!;
                    }
                    const parsed = JSON.parse(source);
                    // The object tree cannot represent duplicate fields or exact decimal tokens.
                    // Keep the received spelling whenever conversion would change the display.
                    const exactText = formatJsonText(source);
                    if (formatJsonText(JSON.stringify(parsed)) !== exactText) {
                      return <pre className={`response-code m-0 rounded-lg bg-[var(--sk-code-surface)] p-3 font-mono text-xs text-[var(--pp-text)] ${wrapLines ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'overflow-x-auto'}`}>{exactText}</pre>;
                    }
                    return (
                      <JsonTreeViewer
                        data={parsed}
                        indentSize={indentSize}
                        wrapLines={wrapLines}
                        collapseTrigger={collapseTrigger}
                      />
                    );
                  } catch {
                    // Fallback to preformatted text below
                  }
                }
                const displayText = formatted.text || '(Empty body)';
                const rawLines = displayText.split('\n');
                const activeQuery = findOpen ? findQuery.trim() : '';
                const activeQueryLower = activeQuery.toLowerCase();
                return (
                  <div
                    className={`response-code rounded-lg bg-[var(--sk-code-surface)] py-1.5 font-mono text-[var(--pp-text)] ${
                      wrapLines ? 'overflow-x-hidden' : 'overflow-x-auto'
                    }`}
                  >
                    {rawLines.map((lineText, idx) => {
                      let rendered: React.ReactNode = lineText || ' ';
                      if (activeQueryLower && lineText.toLowerCase().includes(activeQueryLower)) {
                        const parts: React.ReactNode[] = [];
                        const lower = lineText.toLowerCase();
                        let cursor = 0;
                        let localMatch = 0;
                        const baseOffset = findMatches.lineMatchOffsets[idx] ?? 0;
                        let pos = lower.indexOf(activeQueryLower, cursor);
                        while (pos !== -1) {
                          if (pos > cursor) parts.push(lineText.slice(cursor, pos));
                          const globalMatchIdx = baseOffset + localMatch;
                          const isActive = findMatches.total > 0 && globalMatchIdx === findMatchIdx % findMatches.total;
                          parts.push(
                            <mark
                              key={`${idx}-${localMatch}`}
                              ref={isActive ? activeMarkRef : undefined}
                              className={
                                isActive
                                  ? 'rounded bg-amber-500 px-0.5 text-black'
                                  : 'rounded bg-yellow-300/40 px-0.5 text-inherit'
                              }
                            >
                              {lineText.slice(pos, pos + activeQuery.length)}
                            </mark>,
                          );
                          localMatch += 1;
                          cursor = pos + activeQuery.length;
                          pos = lower.indexOf(activeQueryLower, cursor);
                        }
                        if (cursor < lineText.length) parts.push(lineText.slice(cursor));
                        rendered = parts;
                      }
                      return (
                        <div key={idx} className="response-line flex items-start px-2 hover:bg-[var(--pp-surface-elevated)]/60">
                          <span className="mr-3 w-8 shrink-0 select-none text-right response-line-number tabular-nums">
                            {idx + 1}
                          </span>
                          <span className={`min-w-0 flex-1 ${wrapLines ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'whitespace-pre'}`}>
                            {rendered}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )
        ) : tab === 'headers' ? (
          <table className="response-table font-mono">
            <thead>
              <tr className="border-b border-[var(--pp-border)] text-[var(--pp-text-muted)]">
                <th className="py-1 pr-4">Name</th>
                <th className="py-1">Value</th>
              </tr>
            </thead>
            <tbody>
              {res.headers.map((h, i) => (
                <tr key={`${h.name}-${i}`} className="border-b border-[var(--pp-border)]/50">
                  <td className="py-1 pr-4 text-[var(--pp-text)]">{h.name}</td>
                  <td className="py-1 text-[var(--pp-text-muted)]">{h.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'cookies' ? (
          <table className="response-table font-mono">
            <thead>
              <tr className="border-b border-[var(--pp-border)] text-[var(--pp-text-muted)]">
                <th className="py-1 pr-4">Name</th>
                <th className="py-1 pr-4">Value</th>
                <th className="py-1">Domain / Path</th>
              </tr>
            </thead>
            <tbody>
              {res.cookies.map((c, i) => (
                <tr key={`${c.name}-${i}`} className="border-b border-[var(--pp-border)]/50">
                  <td className="py-1 pr-4 text-[var(--pp-text)]">{c.name}</td>
                  <td className="py-1 pr-4 text-[var(--pp-text-muted)]">{c.value}</td>
                  <td className="py-1 text-[var(--pp-text-muted)]">
                    {c.domain}
                    {c.path}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'tests' ? (
          <div className="space-y-1.5 text-xs">
            <RegressionTestBuilder key={activeTabId} observedStatus={res.statusCode} />
            {res.assertions.length === 0 ? (
              <StatusState kind="empty" title="No test results" description="Add a post-response script with pm.test(...) to run assertions." />
            ) : (
              res.assertions.map((a, i) => (
                <div key={`${a.name}-${i}`} className="flex items-start justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                  <div>
                    <div className="font-medium text-[var(--pp-text)]">{a.name}</div>
                    {a.error ? <div className="mt-0.5 font-mono text-xs text-[var(--pp-danger)]">{a.error}</div> : null}
                  </div>
                  <Badge tone={a.passed ? 'success' : 'danger'}>{a.passed ? 'PASS' : 'FAIL'}</Badge>
                </div>
              ))
            )}
          </div>
        ) : tab === 'console' ? (
          <div className="space-y-1 font-mono text-xs">
            {res.consoleOutput.length === 0 ? (
              <StatusState kind="empty" title="No console output" description="Use console.log(...) in approved scripts to emit diagnostics." />
            ) : (
              res.consoleOutput.map((c, i) => (
                <div key={i} className="rounded border border-[var(--pp-border)]/50 px-2 py-1 text-[var(--pp-text-muted)]">
                  <span>{c}</span>
                </div>
              ))
            )}
          </div>
        ) : tab === 'visualize' ? (
          res.visualizer ? (
            (() => {
              const dataObj = (res.visualizer.data && typeof res.visualizer.data === 'object'
                ? res.visualizer.data
                : {}) as Record<string, unknown>;
              const rendered = res.visualizer.template.replace(
                /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
                (_, key: string) => String(dataObj[key] ?? ''),
              );
              return (
                <iframe
                  title="Response Visualizer"
                  sandbox=""
                  srcDoc={rendered}
                  className="h-72 w-full rounded border border-[var(--pp-border)] bg-white"
                />
              );
            })()
          ) : (
            <StatusState
              kind="empty"
              title="No visualizer output"
              description="Call pm.visualizer.set(template, data) in a post-response script to render HTML here."
            />
          )
        ) : tab === 'diff' ? (
          (() => {
            const examples = examplesQuery.data?.items ?? [];
            const pastRuns = (historyQuery.data?.items ?? []).filter(
              (h) => h.requestId === activeTabId && h.runId !== res.runId && (h.bodyText !== null || h.byteCount === 0),
            );
            const candidates: Array<{ id: string; label: string; body: string; status: number | null; totalMs?: number; truncated?: boolean }> = [
              ...examples.map((ex) => ({
                id: `ex:${ex.id}`,
                label: `Example: ${ex.name} (${ex.statusCode})`,
                body: ex.body ?? '',
                status: ex.statusCode,
              })),
              ...pastRuns.map((h) => ({
                id: `run:${h.runId}`,
                label: `History: ${new Date(h.startedAt).toLocaleTimeString()} (${h.statusCode ?? h.status})`,
                body: h.bodyText ?? '',
                status: h.statusCode,
                totalMs: h.timings.totalMs,
                truncated: h.truncated,
              })),
            ];
            if (candidates.length === 0) {
              return (
                <StatusState
                  kind="empty"
                  title="Nothing to diff against"
                  description="Save an Example or run this request at least twice to compare responses."
                />
              );
            }
            return <ResponseComparison key={activeTabId} current={res} baselines={candidates} />;
          })()
        ) : tab === 'types' ? (
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {(['typescript', 'zod', 'pydantic', 'go'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setTypeLang(lang)}
                    className={`rounded border px-2 py-0.5 capitalize ${
                      typeLang === lang
                        ? 'border-[var(--pp-accent)] bg-[var(--pp-accent)] text-[var(--pp-accent-contrast)]'
                        : 'border-[var(--pp-border)] text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void copyText(generateTypesFromJson(res.bodyText, typeLang))}
              >
                <Copy className="h-3 w-3" /> Copy Types
              </Button>
            </div>
            <pre className="m-0 whitespace-pre-wrap break-words rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 font-mono text-xs text-[var(--pp-text)]">
              {generateTypesFromJson(res.bodyText, typeLang)}
            </pre>
          </div>
        ) : tab === 'contract' ? (
          <div className="space-y-2.5 text-xs">
            <div className="grid gap-2 md:grid-cols-3">
              <label className="space-y-1">
                <span className="text-[var(--pp-text-muted)]">Expected Status</span>
                <input
                  type="number"
                  value={contractStatus}
                  onChange={(e) => setContractStatus(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--pp-text-muted)]">Expected Content-Type</span>
                <input
                  type="text"
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                />
              </label>
              <div className="flex items-end">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!res.bodyText) return;
                    try {
                      setContractSchema(JSON.stringify(inferSimpleSchema(JSON.parse(res.bodyText)), null, 2));
                    } catch {
                      void uiAlert('Response body is not valid JSON', 'Schema Inference');
                    }
                  }}
                >
                  Infer Schema from Response
                </Button>
              </div>
            </div>
            <textarea
              rows={4}
              value={contractSchema}
              onChange={(e) => setContractSchema(e.target.value)}
              placeholder='{"type":"object","required":["id"],"properties":{"id":{"type":"integer"}}}'
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-xs text-[var(--pp-text)]"
            />
            {(() => {
              const check = validateResponseContract(res, {
                expectedStatus: contractStatus.trim() ? Number(contractStatus) : undefined,
                expectedContentType: contractType.trim() || undefined,
                schemaJson: contractSchema,
              });
              return (
                <div className="space-y-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={check.status === 'passed' ? 'success' : check.status === 'skipped' ? 'warning' : 'danger'}>
                      CONTRACT {check.status.toUpperCase()}
                    </Badge>
                    {check.status === 'passed' ? <span className="text-[var(--pp-success)]">Response matches contract.</span> : null}
                  </div>
                  {check.issues.map((iss, i) => (
                    <div key={i} className="font-mono text-xs text-[var(--pp-danger)]">
                      {iss.path}: {iss.message}
                    </div>
                  ))}
                  {examplesQuery.data?.items && examplesQuery.data.items.length > 0 && (
                    <div className="mt-2 border-t border-[var(--pp-border)] pt-2 space-y-1">
                      <div className="font-semibold text-[var(--pp-text)]">
                        Contract Drift vs Saved Example ({examplesQuery.data.items[0]!.name}):
                      </div>
                      {(() => {
                        const base = examplesQuery.data.items[0]!;
                        const drifts: Array<{ kind: 'breaking' | 'non-breaking'; msg: string }> = [];
                        if (base.statusCode !== res.statusCode) {
                          drifts.push({ kind: 'breaking', msg: `Status changed: ${base.statusCode} → ${res.statusCode}` });
                        }
                        try {
                          const bJson = JSON.parse(base.bodyText ?? '') as Record<string, unknown>;
                          const lJson = JSON.parse(res.bodyText ?? '') as Record<string, unknown>;
                          if (bJson && lJson && typeof bJson === 'object' && typeof lJson === 'object') {
                            for (const k of Object.keys(bJson)) {
                              if (!(k in lJson)) drifts.push({ kind: 'breaking', msg: `Removed field: "${k}"` });
                              else if (typeof bJson[k] !== typeof lJson[k]) {
                                drifts.push({ kind: 'breaking', msg: `Type changed for "${k}": ${typeof bJson[k]} → ${typeof lJson[k]}` });
                              }
                            }
                            for (const k of Object.keys(lJson)) {
                              if (!(k in bJson)) drifts.push({ kind: 'non-breaking', msg: `Added field: "${k}"` });
                            }
                          }
                        } catch {
                          // non-JSON
                        }
                        if (drifts.length === 0) {
                          return <div className="text-[var(--pp-success)]">No contract drift detected.</div>;
                        }
                        return drifts.map((d, i) => (
                          <div
                            key={i}
                            className={`font-mono text-xs ${
                              d.kind === 'breaking' ? 'text-[var(--pp-danger)]' : 'text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            [{d.kind.toUpperCase()}] {d.msg}
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : tab === 'security' ? (
          <div className="space-y-3 text-xs">
            <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 space-y-2">
              <div className="font-semibold text-[var(--pp-text)]">Network Timing Waterfall</div>
              <div className="grid grid-cols-5 gap-2 font-mono text-xs">
                {[
                  ['DNS', res.timings.dnsMs, 'bg-sky-500'],
                  ['TCP', res.timings.connectMs, 'bg-indigo-500'],
                  ['TLS', res.timings.tlsMs, 'bg-violet-500'],
                  ['TTFB', res.timings.ttfbMs, 'bg-emerald-500'],
                  ['Download', res.timings.downloadMs, 'bg-amber-500'],
                ].map(([label, val, color]) => {
                  const num = typeof val === 'number' ? val : 0;
                  const pct = res.timings.totalMs > 0 ? Math.min(100, Math.round((num / res.timings.totalMs) * 100)) : 0;
                  return (
                    <div key={String(label)} className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                      <div className="flex justify-between text-xs text-[var(--pp-text-muted)]">
                        <span>{label}</span>
                        <span>{val !== null ? `${num.toFixed(1)} ms` : '—'}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[var(--pp-border)]">
                        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 space-y-1.5">
              <div className="font-semibold text-[var(--pp-text)]">OWASP API Security & PII Audit</div>
              {(() => {
                const hMap = new Map(res.headers.map((h) => [h.name.toLowerCase(), h.value]));
                const findings: Array<{ sev: 'high' | 'medium' | 'low'; msg: string }> = [];
                if (!hMap.has('x-content-type-options')) findings.push({ sev: 'low', msg: 'Missing X-Content-Type-Options: nosniff header' });
                if (!hMap.has('strict-transport-security')) findings.push({ sev: 'low', msg: 'Missing Strict-Transport-Security (HSTS) header' });
                if (hMap.get('access-control-allow-origin') === '*') findings.push({ sev: 'medium', msg: 'Wildcard CORS (Access-Control-Allow-Origin: *)' });
                if (hMap.has('x-powered-by')) findings.push({ sev: 'low', msg: `Server fingerprint disclosed (X-Powered-By: ${hMap.get('x-powered-by')})` });
                const body = res.bodyText ?? '';
                if (/eyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{10,}\./.test(body)) findings.push({ sev: 'medium', msg: 'JWT token detected in response body' });
                if (/(?:SQLSTATE|syntax error at or near|ORA-\d{4,5})/i.test(body)) findings.push({ sev: 'high', msg: 'Database/SQL error message exposed in response body' });
                if (findings.length === 0) {
                  return <div className="text-[var(--pp-success)]">No OWASP header or PII leak issues detected.</div>;
                }
                return findings.map((f, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Badge tone={f.sev === 'high' ? 'danger' : f.sev === 'medium' ? 'warning' : 'neutral'}>{f.sev.toUpperCase()}</Badge>
                    <span className="text-[var(--pp-text)]">{f.msg}</span>
                  </div>
                ));
              })()}
            </div>
          </div>
        ) : tab === 'promote' ? (
          <div className="space-y-2.5 text-xs">
            {(() => {
              let extracted: { found: boolean; value: unknown } = { found: false, value: undefined };
              if (promoteSource === 'header') {
                const hdr = res.headers.find((h) => h.name.toLowerCase() === promotePath.trim().toLowerCase());
                extracted = hdr ? { found: true, value: hdr.value } : { found: false, value: undefined };
              } else if (res.bodyText) {
                try {
                  extracted = extractJsonPathText(res.bodyText, promotePath);
                } catch {
                  extracted = { found: false, value: undefined };
                }
              }
              const scalarStr =
                extracted.found && extracted.value !== null && typeof extracted.value !== 'object'
                  ? String(extracted.value)
                  : extracted.found
                    ? JSON.stringify(extracted.value)
                    : '';
              return (
                <>
                  <div className="grid gap-2 md:grid-cols-4">
                    <label className="space-y-1">
                      <span className="text-[var(--pp-text-muted)]">Source</span>
                      <select
                        value={promoteSource}
                        onChange={(e) => setPromoteSource(e.target.value as 'json' | 'header')}
                        className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                      >
                        <option value="json">JSON Body Path</option>
                        <option value="header">Response Header</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--pp-text-muted)]">{promoteSource === 'json' ? 'JSON Path (e.g. data.token)' : 'Header Name'}</span>
                      <input
                        type="text"
                        value={promotePath}
                        onChange={(e) => setPromotePath(e.target.value)}
                        className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--pp-text-muted)]">Target Scope</span>
                      <select
                        value={promoteTarget}
                        onChange={(e) => setPromoteTarget(e.target.value as 'environment' | 'collection')}
                        className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                      >
                        <option value="environment">Active Environment</option>
                        <option value="collection">Collection Variables</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--pp-text-muted)]">Variable Name</span>
                      <input
                        type="text"
                        value={promoteVarName}
                        onChange={(e) => setPromoteVarName(e.target.value)}
                        placeholder="auth_token"
                        className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                    <span className="font-mono">
                      Preview:{' '}
                      {extracted.found ? (promoteSecret ? '••••••' : scalarStr) : <span className="text-[var(--pp-warning)]">Path not found</span>}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={promoteSecret} onChange={(e) => setPromoteSecret(e.target.checked)} />
                        Secret
                      </label>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!extracted.found || !promoteVarName.trim()}
                        onClick={async () => {
                          try {
                            const key = promoteVarName.trim();
                            if (promoteTarget === 'environment') {
                              if (!activeEnvironmentId) {
                                await uiAlert('Select an active environment in the top bar first.', 'No Environment Selected');
                                return;
                              }
                              const envs = await postpeckerApi.listEnvironments(activeWorkspaceId);
                              const env = envs.items.find((e) => e.id === activeEnvironmentId);
                              if (!env) return;
                              const nextVars = env.variables.some((v) => v.key === key)
                                ? env.variables.map((v) => (v.key === key ? { ...v, value: scalarStr, isSecret: promoteSecret, enabled: true } : v))
                                : [...env.variables, { id: `v-${Date.now()}`, key, value: scalarStr, enabled: true, isSecret: promoteSecret }];
                              await postpeckerApi.saveEnvironment({ ...env, variables: nextVars });
                              queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
                            } else {
                              const activeReq = openTabs.find((t) => t.id === activeTabId)?.draft;
                              if (!activeReq) return;
                              const tree = await postpeckerApi.listWorkspaceTree(activeWorkspaceId);
                              const col = tree.items.find((c) => c.id === activeReq.collectionId);
                              if (!col) return;
                              const nextVars = col.variables.some((v) => v.key === key)
                                ? col.variables.map((v) => (v.key === key ? { ...v, value: scalarStr, isSecret: promoteSecret, enabled: true } : v))
                                : [...col.variables, { id: `v-${Date.now()}`, key, value: scalarStr, enabled: true, isSecret: promoteSecret }];
                              await postpeckerApi.updateCollection(col.id, { variables: nextVars });
                              queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                            }
                            setPromoteNote(`Saved {{${key}}} to ${promoteTarget}.`);
                          } catch (err) {
                            void uiAlert(err instanceof Error ? err.message : 'Failed to save variable', 'Promote Failed');
                          }
                        }}
                      >
                        Save Variable
                      </Button>
                    </div>
                  </div>
                  {promoteNote ? <p className="text-xs text-[var(--pp-success)]">{promoteNote}</p> : null}
                </>
              );
            })()}
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            {(examplesQuery.data?.items ?? []).length === 0 ? (
              <StatusState
                kind="empty"
                title="No saved examples"
                description="Execute a request and click Save Example to capture a response snapshot."
              />
            ) : (
              examplesQuery.data?.items.map((ex) => {
                const exBody = ex.body ?? ex.bodyText ?? '';
                return (
                  <div key={ex.id} className="space-y-1.5 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--pp-text)]">{ex.name}</span>
                        <Badge tone={ex.statusCode < 400 ? 'success' : 'danger'}>{ex.statusCode}</Badge>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const exHeaders = (ex.headers ?? []).map((h) => {
                              const headerObj = h as { name?: string; key?: string; value: string };
                              return {
                                name: headerObj.name ?? headerObj.key ?? '',
                                value: headerObj.value,
                              };
                            });
                            const contentType =
                              exHeaders.find((h) => h.name.toLowerCase() === 'content-type')?.value ??
                              (exBody.trim().startsWith('{') || exBody.trim().startsWith('[')
                                ? 'application/json'
                                : 'text/plain');
                            const now = new Date().toISOString();
                            useAppStore.getState().setResponse(activeTabId, {
                              runId: ex.id,
                              requestId: activeTabId,
                              executionMode: 'backend-runner',
                              status: 'completed',
                              statusCode: ex.statusCode,
                              statusText: 'Saved Example',
                              headers: exHeaders,
                              cookies: [],
                              bodyText: exBody,
                              bodyBase64: null,
                              contentType,
                              byteCount: exBody.length,
                              truncated: false,
                              timings: { totalMs: 0, dnsMs: null, connectMs: null, tlsMs: null, ttfbMs: null, downloadMs: null },
                              assertions: [],
                              consoleOutput: [`Loaded saved example "${ex.name}"`],
                              error: null,
                              startedAt: now,
                              finishedAt: now,
                            });
                            setTab('body');
                          }}
                        >
                          View Response
                        </Button>
                        {exBody ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateActiveDraft((p) => ({
                                ...p,
                                body: { mode: 'raw', language: 'json', raw: exBody },
                              }))
                            }
                          >
                            Use Body
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Rename example"
                          onClick={async () => {
                            const nextName = await uiPrompt('Rename Example', { defaultValue: ex.name });
                            if (!nextName?.trim()) return;
                            await postpeckerApi.updateExample(ex.id, { name: nextName.trim() });
                            queryClient.invalidateQueries({ queryKey: ['examples', activeTabId, sessionToken] });
                            queryClient.invalidateQueries({ queryKey: ['workspace-tree'] });
                          }}
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Delete example"
                          onClick={async () => {
                            if (
                              await uiConfirm(`Delete saved example "${ex.name}"?`, {
                                title: 'Delete Example',
                                confirmLabel: 'Delete',
                                danger: true,
                              })
                            ) {
                              await postpeckerApi.deleteExample(ex.id);
                              queryClient.invalidateQueries({ queryKey: ['examples', activeTabId, sessionToken] });
                              queryClient.invalidateQueries({ queryKey: ['workspace-tree'] });
                            }
                          }}
                        >
                          <Trash2 className="h-3 w-3 text-[var(--pp-danger)]" />
                        </Button>
                      </div>
                    </div>
                    {exBody ? (
                      <pre className="mt-1 max-h-24 overflow-auto font-mono text-xs text-[var(--pp-text-muted)]">
                        {exBody}
                      </pre>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
}
