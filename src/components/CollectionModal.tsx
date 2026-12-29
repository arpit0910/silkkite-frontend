import { uiPrompt } from './DialogModal.js';
import { CollectionCiStarter } from './CollectionCiStarter.js';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus, Trash2, X } from 'lucide-react';
import type { AuthConfig, Collection, RequestDefinition, VariableEntry } from '../contracts/index.js';
import { Button } from '../ui/index.js';
import { postpeckerApi, safeUuid } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { extractTemplateVariables } from './RequestEditor.js';

interface CollectionModalProps {
  collections: Collection[];
  requests?: RequestDefinition[];
}

interface CollectionEditorProps {
  collection: Collection;
  collections: Collection[];
  requests?: RequestDefinition[];
  embedded?: boolean;
  onClose?: () => void;
}

export function CollectionModal({ collections, requests = [] }: CollectionModalProps) {
  const { editingCollectionId, setEditingCollectionId } = useAppStore();
  const collection = collections.find((c) => c.id === editingCollectionId) ?? null;
  if (!collection) return null;
  return (
    <CollectionEditor
      collection={collection}
      collections={collections}
      requests={requests}
      embedded={false}
      onClose={() => setEditingCollectionId(null)}
    />
  );
}

export function CollectionEditor({
  collection,
  collections,
  requests = [],
  embedded = false,
  onClose,
}: CollectionEditorProps) {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, activeEnvironmentId, setEditingCollectionId } = useAppStore();
  const closeEditor = onClose ?? (() => setEditingCollectionId(null));

  const envQuery = useQuery({
    queryKey: ['environments', activeWorkspaceId],
    queryFn: () => postpeckerApi.listEnvironments(activeWorkspaceId),
    enabled: Boolean(activeWorkspaceId),
  });
  const allEnvs = envQuery.data?.items ?? [];
  const activeEnv =
    allEnvs.find((e) => e.id === activeEnvironmentId) ??
    allEnvs.find((e) => e.name.toLowerCase() === collection.name.toLowerCase()) ??
    allEnvs.find(
      (e) =>
        e.name.toLowerCase().includes(collection.name.toLowerCase()) ||
        collection.name.toLowerCase().includes(e.name.toLowerCase()),
    ) ??
    null;
  const [syncEnvId, setSyncEnvId] = useState<string>('');
  const selectedSyncEnv = allEnvs.find((e) => e.id === syncEnvId) ?? activeEnv ?? allEnvs[0] ?? null;

  const [tab, setTab] = useState<'overview' | 'auth' | 'scripts' | 'variables' | 'sdk' | 'git' | 'docs' | 'deps' | 'general'>('overview');
  const [depGraph, setDepGraph] = useState<Awaited<ReturnType<typeof postpeckerApi.getCollectionDependencyGraph>> | null>(null);
  const [sdkLang, setSdkLang] = useState<'typescript' | 'python' | 'go'>('typescript');
  const [sdkPackageName, setSdkPackageName] = useState('');
  const [sdkResult, setSdkResult] = useState<Awaited<ReturnType<typeof postpeckerApi.generateSdk>> | null>(null);
  const [sdkActiveFile, setSdkActiveFile] = useState(0);
  const [gitConnections, setGitConnections] = useState<Awaited<ReturnType<typeof postpeckerApi.listGitSync>>['items']>([]);
  const [gitProvider, setGitProvider] = useState<'github' | 'gitlab' | 'bitbucket'>('github');
  const [gitRepoUrl, setGitRepoUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('main');
  const [gitFilePath, setGitFilePath] = useState('openapi.yaml');
  const [gitToken, setGitToken] = useState('');
  const [gitDiffPreview, setGitDiffPreview] = useState<string | null>(null);
  const [docsTitle, setDocsTitle] = useState('');
  const [docsAccent, setDocsAccent] = useState('#6366f1');
  const [docsLogoUrl, setDocsLogoUrl] = useState('');
  const [docsVersionTag, setDocsVersionTag] = useState('v1');
  const [docsCustomCss, setDocsCustomCss] = useState('');
  const [docsCustomDomain, setDocsCustomDomain] = useState('');
  const [docsShareUrl, setDocsShareUrl] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [variables, setVariables] = useState<VariableEntry[]>([]);
  const [auth, setAuth] = useState<AuthConfig>({ type: 'none' });
  const [preScript, setPreScript] = useState('');
  const [postScript, setPostScript] = useState('');
  const [scriptsApproved, setScriptsApproved] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [exportPreview, setExportPreview] = useState<string | null>(null);
  const [docsView, setDocsView] = useState(false);
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  const [scanFindings, setScanFindings] = useState<Array<{ location: string; kind: string; snippet: string }> | null>(null);
  const [governanceResult, setGovernanceResult] = useState<Awaited<ReturnType<typeof postpeckerApi.lintCollectionGovernance>> | null>(null);
  const [prs, setPrs] = useState<Awaited<ReturnType<typeof postpeckerApi.listCollectionPrs>>['items'] | null>(null);
  const [refreshContent, setRefreshContent] = useState('');
  const [refreshDiff, setRefreshDiff] = useState<Awaited<ReturnType<typeof postpeckerApi.refreshCollection>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const codeQuery = useQuery({
    queryKey: ['collection-code', collection?.id],
    queryFn: () => postpeckerApi.getCollectionCode(collection!.id),
    enabled: Boolean(collection?.id),
  });

  const joinedMembersQuery = useQuery({
    queryKey: ['collection-joined-members', collection?.id],
    queryFn: () => postpeckerApi.listCollectionJoinedMembers(collection!.id),
    enabled: Boolean(collection?.id) && collection?.workspaceId === activeWorkspaceId,
  });

  useEffect(() => {
    setTab('overview');
  }, [collection.id]);

  useEffect(() => {
    if (!collection) return;
    setName(collection.name);
    setDescription(collection.description ?? '');
    setVariables(collection.variables ?? []);
    setAuth(collection.auth ?? { type: 'none' });
    setPreScript(collection.scripts?.preRequest?.code ?? '');
    setPostScript(collection.scripts?.postResponse?.code ?? '');
    setScriptsApproved(
      (collection.scripts?.preRequest?.approved ?? true) &&
        (collection.scripts?.postResponse?.approved ?? true),
    );
    setExportPreview(null);
    setBulkNote(null);
    setScanFindings(null);
    setError(null);
  }, [collection]);

  const isReadOnly =
    Boolean(collection && ((collection as { isJoined?: boolean }).isJoined || collection.workspaceId !== activeWorkspaceId)) ||
    useAppStore.getState().userRole === 'VIEWER' ||
    useAppStore.getState().userRole === 'TESTER';

  const origApproved =
    (collection.scripts?.preRequest?.approved ?? true) &&
    (collection.scripts?.postResponse?.approved ?? true);
  const isDirty =
    name !== collection.name ||
    description !== (collection.description ?? '') ||
    JSON.stringify(variables) !== JSON.stringify(collection.variables ?? []) ||
    JSON.stringify(auth) !== JSON.stringify(collection.auth ?? { type: 'none' }) ||
    preScript !== (collection.scripts?.preRequest?.code ?? '') ||
    postScript !== (collection.scripts?.postResponse?.code ?? '') ||
    scriptsApproved !== origApproved;

  const remoteAction = useMutation({ mutationFn: (action: () => Promise<void>) => action(), onMutate: () => { setError(null); setBulkNote(null); }, onError: (err) => setError(err instanceof Error ? err.message : 'The action failed. Try again.') });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!collection) return;
      return postpeckerApi.updateCollection(collection.id, {
        name: name.trim() || collection.name,
        description,
        variables,
        auth,
        scripts: {
          preRequest: { code: preScript, approved: scriptsApproved },
          postResponse: { code: postScript, approved: scriptsApproved },
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
      setBulkNote('Collection saved.');
      if (!embedded) closeEditor();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Failed to save collection');
    },
  });

  return (
    <div
      onClick={(event) => { if (!embedded && event.target === event.currentTarget) closeEditor(); }}
      role={embedded ? 'region' : 'dialog'}
      aria-label="Collection settings"
      className={
        embedded
          ? 'flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--pp-bg)]'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4'
      }
    >
      <div
        className={
          embedded
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--pp-bg)]'
            : 'flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl'
        }
      >
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">{collection.name}</h2>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--pp-text-muted)]">
              <span>Collection variables &amp; inherited authorization</span>
              {codeQuery.data?.code ? (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(codeQuery.data.code);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1500);
                  }}
                  title="Copy collection invite code"
                  className="inline-flex items-center gap-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--pp-text)] hover:border-[var(--pp-accent)]"
                >
                  Code: {codeQuery.data.code}
                  <Copy className="h-3 w-3" />
                  {copiedCode ? <span className="text-[var(--pp-success)]">Copied</span> : null}
                </button>
              ) : null}
            </div>
          </div>
          {!embedded ? (
            <button
              type="button"
              aria-label="Close collection settings"
              onClick={closeEditor}
              className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="flex gap-4 border-b border-[var(--pp-border)] px-4 text-xs">
          {([
            ['overview', 'Overview'],
            ['auth', 'Authorization'],
            ['scripts', 'Scripts'],
            ['variables', `Variables (${variables.length})`],
            ['sdk', 'SDKs'],
            ['git', 'Git Sync'],
            ['docs', 'Docs Hub'],
            ['deps', 'Dependencies'],
            ['general', 'General'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`py-2 ${
                tab === key
                  ? 'border-b-2 border-[var(--pp-accent)] font-semibold text-[var(--pp-text)]'
                  : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {tab === 'overview' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-4">
                <div className="space-y-1">
                  <h3 className="m-0 text-base font-bold text-[var(--pp-text)]">{collection.name}</h3>
                  <p className="m-0 whitespace-pre-wrap text-xs text-[var(--pp-text-muted)]">
                    {description.trim() || 'No description added yet. Add documentation or environment notes below.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[var(--pp-text-muted)]">
                  <span className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono">
                    {requests.filter((r) => r.collectionId === collection.id).length} requests
                  </span>
                  <span className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono">
                    {variables.length} vars
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTab('auth')}
                  className="rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-left transition-colors hover:border-[var(--pp-accent)]"
                >
                  <div className="font-semibold text-[var(--pp-text)]">Inherited Authorization</div>
                  <div className="mt-1 text-[11px] text-[var(--pp-text-muted)]">
                    Current: <span className="font-mono font-semibold text-[var(--pp-text)]">{auth.type}</span> · Used by child folders &amp; requests set to &ldquo;Inherit from parent&rdquo;.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('scripts')}
                  className="rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-left transition-colors hover:border-[var(--pp-accent)]"
                >
                  <div className="font-semibold text-[var(--pp-text)]">Collection Scripts</div>
                  <div className="mt-1 text-[11px] text-[var(--pp-text-muted)]">
                    Pre-request ({preScript.trim() ? 'configured' : 'empty'}) &amp; Post-response ({postScript.trim() ? 'configured' : 'empty'})
                  </div>
                </button>
              </div>
            </div>
          ) : null}

          {tab === 'scripts' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[var(--pp-text-muted)]">
                  Collection-level scripts run for every request in this collection.
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--pp-text)]">
                  <input
                    type="checkbox"
                    checked={scriptsApproved}
                    onChange={(e) => setScriptsApproved(e.target.checked)}
                  />
                  Approved
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Pre-request Script (QuickJS pm.*)</span>
                <textarea
                  rows={5}
                  placeholder="// Runs before each request in this collection"
                  value={preScript}
                  onChange={(e) => setPreScript(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] font-mono text-[11px] text-[var(--pp-text)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Post-response Script (QuickJS pm.*)</span>
                <textarea
                  rows={5}
                  placeholder="// Runs after each response in this collection"
                  value={postScript}
                  onChange={(e) => setPostScript(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] font-mono text-[11px] text-[var(--pp-text)]"
                />
              </label>
            </div>
          ) : null}

          {tab === 'variables' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[var(--pp-text-muted)]">
                  Resolved for all requests in this collection (overridden by Environment variables)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const colRequests = requests.filter((r) => r.collectionId === collection.id);
                      const existingKeys = new Set(variables.map((v) => v.key));
                      const additions: VariableEntry[] = [];
                      for (const r of colRequests) {
                        for (const key of extractTemplateVariables(r)) {
                          if (!existingKeys.has(key)) {
                            existingKeys.add(key);
                            additions.push({
                              id: safeUuid(),
                              key,
                              value: '',
                              isSecret: false,
                              enabled: true,
                            });
                          }
                        }
                      }
                      if (additions.length > 0) {
                        setVariables((prev) => [...prev, ...additions]);
                      }
                    }}
                  >
                    Detect {'{{vars}}'}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      setVariables((prev) => [
                        ...prev,
                        { id: safeUuid(), key: '', value: '', isSecret: false, enabled: true },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add variable
                  </Button>
                </div>
              </div>
              {allEnvs.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-[11px]">
                  <span className="text-[var(--pp-text-muted)]">
                    Pull values set in Sidebar Environments into this collection:
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Select environment to sync"
                      value={selectedSyncEnv?.id ?? ''}
                      onChange={(e) => setSyncEnvId(e.target.value)}
                      className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                    >
                      {allEnvs.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!selectedSyncEnv || isReadOnly}
                      onClick={() => {
                        if (!selectedSyncEnv) return;
                        setVariables((prev) => {
                          const map = new Map(prev.map((v) => [v.key, v]));
                          for (const ev of selectedSyncEnv.variables) {
                            if (!ev.key.trim()) continue;
                            const existing = map.get(ev.key);
                            if (existing) {
                              map.set(ev.key, {
                                ...existing,
                                value: ev.value !== '' ? ev.value : existing.value,
                                enabled: ev.enabled,
                              });
                            } else {
                              map.set(ev.key, { ...ev, id: safeUuid() });
                            }
                          }
                          return Array.from(map.values());
                        });
                        setBulkNote(
                          `Synced variable values from "${selectedSyncEnv.name}". Click Save Collection to persist.`,
                        );
                      }}
                    >
                      Sync from Env
                    </Button>
                  </div>
                </div>
              ) : null}
              {variables.length === 0 ? (
                <p className="py-4 text-center text-[var(--pp-text-muted)]">
                  No collection variables yet.
                </p>
              ) : null}
              {variables.map((entry, idx) => (
                <div key={entry.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Enable variable ${idx + 1}`}
                    checked={entry.enabled}
                    onChange={(e) =>
                      setVariables((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item)),
                      )
                    }
                  />
                  <input
                    type="text"
                    placeholder="Key"
                    value={entry.key}
                    onChange={(e) =>
                      setVariables((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                      )
                    }
                    className="w-44 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type={entry.isSecret ? 'password' : 'text'}
                    placeholder={
                      (() => {
                        const envVal = selectedSyncEnv?.variables.find(
                          (ev) => ev.enabled && ev.key === entry.key && ev.value !== '',
                        );
                        if (!envVal) return 'Value';
                        return envVal.isSecret
                          ? `From "${selectedSyncEnv?.name}": ••••••`
                          : `From "${selectedSyncEnv?.name}": ${envVal.value}`;
                      })()
                    }
                    value={entry.value}
                    onChange={(e) =>
                      setVariables((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                      )
                    }
                    className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
                  />
                  <label className="flex items-center gap-1 text-[11px] text-[var(--pp-text-muted)]">
                    <input
                      type="checkbox"
                      checked={entry.isSecret}
                      onChange={(e) =>
                        setVariables((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, isSecret: e.target.checked } : item)),
                        )
                      }
                    />
                    Secret
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove variable ${idx + 1}`}
                    onClick={() => setVariables((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {activeEnv && activeEnv.variables.length > 0 ? (
                <div className="mt-4 space-y-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--pp-text)]">
                      Active Environment Variables ({activeEnv.name})
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setVariables((prev) => {
                          const map = new Map(prev.map((v) => [v.key, v]));
                          for (const ev of activeEnv.variables) {
                            if (!ev.key.trim()) continue;
                            const existing = map.get(ev.key);
                            if (existing) {
                              map.set(ev.key, { ...existing, value: ev.value, enabled: ev.enabled });
                            } else {
                              map.set(ev.key, { ...ev, id: safeUuid() });
                            }
                          }
                          return Array.from(map.values());
                        });
                        setBulkNote(`Synced variables from "${activeEnv.name}". Click Save Collection to persist.`);
                      }}
                    >
                      Sync to Collection
                    </Button>
                  </div>
                  <div className="divide-y divide-[var(--pp-border)] text-[11px]">
                    {activeEnv.variables.map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between gap-3 py-1">
                        <span className="font-mono font-semibold text-[var(--pp-text)]">{ev.key}</span>
                        <span className="truncate font-mono text-[var(--pp-text-muted)]">
                          {ev.isSecret ? '••••••' : ev.value || '(empty)'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'auth' ? (
            <div className="space-y-3">
              <p className="m-0 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-[11px] text-[var(--pp-text-muted)]">
                Requests and folders configured with <strong className="text-[var(--pp-text)]">Inherit from parent</strong> automatically use this collection authorization.
              </p>
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Collection Default Auth</span>
                <select
                  value={auth.type}
                  onChange={(e) => {
                    const t = e.target.value as AuthConfig['type'];
                    if (t === 'none') setAuth({ type: 'none' });
                    else if (t === 'bearer') setAuth({ type: 'bearer', token: '', prefix: 'Bearer' });
                    else if (t === 'basic') setAuth({ type: 'basic', username: '', password: '' });
                    else if (t === 'apikey') setAuth({ type: 'apikey', key: 'X-API-Key', value: '', in: 'header' });
                  }}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
                >
                  <option value="none">No Auth</option>
                  <option value="bearer">Bearer Token</option>
                  <option value="basic">Basic Auth</option>
                  <option value="apikey">API Key</option>
                </select>
              </label>

              {auth.type === 'bearer' ? (
                <input
                  type="text"
                  placeholder="Bearer token (supports {{variable}})"
                  value={auth.token}
                  onChange={(e) => setAuth({ ...auth, token: e.target.value })}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              ) : null}

              {auth.type === 'basic' ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Username"
                    value={auth.username}
                    onChange={(e) => setAuth({ ...auth, username: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Password"
                    value={auth.password}
                    onChange={(e) => setAuth({ ...auth, password: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                </div>
              ) : null}

              {auth.type === 'apikey' ? (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Key"
                    value={auth.key}
                    onChange={(e) => setAuth({ ...auth, key: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Value"
                    value={auth.value}
                    onChange={(e) => setAuth({ ...auth, value: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <select
                    value={auth.in}
                    onChange={(e) => setAuth({ ...auth, in: e.target.value as 'header' | 'query' })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1.5 text-[var(--pp-text)]"
                  >
                    <option value="header">Header</option>
                    <option value="query">Query Param</option>
                  </select>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'sdk' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
                <select
                  value={sdkLang}
                  onChange={(e) => setSdkLang(e.target.value as 'typescript' | 'python' | 'go')}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                >
                  <option value="typescript">TypeScript (Fetch + Types)</option>
                  <option value="python">Python (Typed Client)</option>
                  <option value="go">Go (net/http Module)</option>
                </select>
                <input
                  type="text"
                  placeholder="Package name (optional)"
                  value={sdkPackageName}
                  onChange={(e) => setSdkPackageName(e.target.value)}
                  className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                    const res = await postpeckerApi.generateSdk(collection.id, {
                      language: sdkLang,
                      packageName: sdkPackageName || undefined,
                    });
                    setSdkResult(res);
                    setSdkActiveFile(0);
                  }); }}
                >
                  Generate Client SDK
                </Button>
              </div>
              {sdkResult && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {sdkResult.files.map((f, idx) => (
                        <button
                          key={f.path}
                          type="button"
                          onClick={() => setSdkActiveFile(idx)}
                          className={`rounded px-2.5 py-1 font-mono text-[11px] ${
                            sdkActiveFile === idx
                              ? 'bg-[var(--pp-accent)] text-[var(--pp-accent-contrast)]'
                              : 'border border-[var(--pp-border)] text-[var(--pp-text-muted)]'
                          }`}
                        >
                          {f.path}
                        </button>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const f = sdkResult.files[sdkActiveFile];
                        if (f) void navigator.clipboard.writeText(f.content);
                        setBulkNote(`Copied ${f?.path ?? 'file'} to clipboard.`);
                      }}
                    >
                      Copy File
                    </Button>
                  </div>
                  <pre className="max-h-72 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 font-mono text-[11px] text-[var(--pp-text)]">
                    {sdkResult.files[sdkActiveFile]?.content ?? ''}
                  </pre>
                </div>
              )}
            </div>
          ) : null}

          {tab === 'git' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 md:grid-cols-2">
                <select
                  value={gitProvider}
                  onChange={(e) => setGitProvider(e.target.value as 'github' | 'gitlab' | 'bitbucket')}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                >
                  <option value="github">GitHub</option>
                  <option value="gitlab">GitLab</option>
                  <option value="bitbucket">Bitbucket</option>
                </select>
                <input
                  type="text"
                  placeholder="https://github.com/org/repo"
                  value={gitRepoUrl}
                  onChange={(e) => setGitRepoUrl(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Branch (e.g. main)"
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="File path (e.g. openapi.yaml)"
                  value={gitFilePath}
                  onChange={(e) => setGitFilePath(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="Provider access token (required for push and pull)"
                  value={gitToken}
                  onChange={(e) => setGitToken(e.target.value)}
                  className="md:col-span-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <div className="md:col-span-2 flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.listGitSync(activeWorkspaceId);
                      setGitConnections(res.items.filter((c) => c.collectionId === collection.id));
                    }); }}
                  >
                    Refresh
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      setError(null);
                      try {
                        await postpeckerApi.connectGitSync({
                          workspaceId: activeWorkspaceId,
                          collectionId: collection.id,
                          provider: gitProvider,
                          repoUrl: gitRepoUrl,
                          branch: gitBranch,
                          filePath: gitFilePath,
                          token: gitToken,
                        });
                        const res = await postpeckerApi.listGitSync(activeWorkspaceId);
                        setGitConnections(res.items.filter((c) => c.collectionId === collection.id));
                        setBulkNote('Git repository connected.');
                      } catch (err) {
                        setError(err instanceof Error ? err.message : String(err));
                      }
                    }); }}
                  >
                    Connect Repository
                  </Button>
                </div>
              </div>

              {gitConnections.map((conn) => (
                <div
                  key={conn.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3"
                >
                  <div>
                    <div className="font-semibold text-[var(--pp-text)]">
                      {conn.provider.toUpperCase()} · {conn.repoUrl}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--pp-text-muted)]">
                      {conn.branch} → {conn.filePath}
                      {conn.lastCommitSha ? ` (${conn.lastCommitSha.slice(0, 8)})` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                        const d = await postpeckerApi.diffGitSync(conn.id);
                        setGitDiffPreview(
                          `+${d.diff.added} / -${d.diff.removed} lines\n` +
                            d.diff.hunks
                              .slice(0, 40)
                              .map((h) => `${h.type === 'add' ? '+' : h.type === 'remove' ? '-' : ' '} ${h.line}`)
                              .join('\n'),
                        );
                      }); }}
                    >
                      Diff
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                        const r = await postpeckerApi.pullGitSync(conn.id);
                        queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                        setBulkNote(`Pulled ${r.updatedRequests} request(s) from Git.`);
                      }); }}
                    >
                      Merge from remote
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                        const r = await postpeckerApi.pushGitSync(conn.id);
                        setBulkNote(`Pushed to ${conn.provider}${r.commitSha ? ` · commit ${r.commitSha.slice(0, 8)}` : ''}.`);
                      }); }}
                    >
                      Push
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                        await postpeckerApi.deleteGitSync(conn.id);
                        setGitConnections((prev) => prev.filter((item) => item.id !== conn.id));
                      }); }}
                    >
                      Disconnect
                    </Button>
                  </div>
                </div>
              ))}

              {gitDiffPreview && (
                <pre className="max-h-48 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 font-mono text-[11px] text-[var(--pp-text)]">
                  {gitDiffPreview}
                </pre>
              )}
            </div>
          ) : null}

          {tab === 'docs' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 md:grid-cols-2">
                <input
                  type="text"
                  placeholder="Custom Portal Title (e.g. Acme Developer Hub)"
                  value={docsTitle}
                  onChange={(e) => setDocsTitle(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Version Tag (e.g. v1, v2)"
                  value={docsVersionTag}
                  onChange={(e) => setDocsVersionTag(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Logo Image URL (optional)"
                  value={docsLogoUrl}
                  onChange={(e) => setDocsLogoUrl(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
                />
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--pp-text-muted)]">Accent Color</span>
                  <input
                    type="color"
                    value={docsAccent}
                    onChange={(e) => setDocsAccent(e.target.value)}
                    className="h-7 w-12 rounded border border-[var(--pp-border)] bg-transparent"
                  />
                </div>
                <textarea
                  rows={3}
                  placeholder="Custom CSS overrides (optional)"
                  value={docsCustomCss}
                  onChange={(e) => setDocsCustomCss(e.target.value)}
                  className="md:col-span-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--pp-text)]"
                />
                <input
                  type="text"
                  placeholder="Custom Domain (e.g. docs.company.com, optional)"
                  value={docsCustomDomain}
                  onChange={(e) => setDocsCustomDomain(e.target.value)}
                  className="md:col-span-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--pp-text)]"
                />
                <div className="md:col-span-2 flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const exported = await postpeckerApi.exportStaticDocs(collection.id, {
                        title: docsTitle || collection.name,
                        accentColor: docsAccent,
                        logoUrl: docsLogoUrl || undefined,
                      });
                      const blob = new Blob([exported.html], { type: 'text/html' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = exported.filename;
                      a.click();
                      URL.revokeObjectURL(url);
                      setBulkNote(`Downloaded static docs bundle: ${exported.filename}`);
                    }); }}
                  >
                    Download Static HTML
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.shareCollection(collection.id, {
                        branding: {
                          title: docsTitle || collection.name,
                          logoUrl: docsLogoUrl || undefined,
                          accentColor: docsAccent,
                          customCss: docsCustomCss || undefined,
                        },
                        versions: [{ version: docsVersionTag || 'v1', label: `${docsVersionTag || 'v1'} (Latest)`, collectionId: collection.id }],
                        hubCollectionIds: [collection.id],
                      });
                      if (docsCustomDomain.trim()) {
                        await postpeckerApi.registerDocsDomain(collection.id, docsCustomDomain.trim(), res.token);
                      }
                      const url = docsCustomDomain.trim() ? `${window.location.origin}/docs/domain/${docsCustomDomain.trim().toLowerCase()}` : `${window.location.origin}/docs/${res.token}`;
                      setDocsShareUrl(url);
                      try { await navigator.clipboard.writeText(url); } catch { /* The published URL remains visible when clipboard permission is denied. */ }
                      setBulkNote(docsCustomDomain.trim() ? `Docs published. Domain mapping saved across restarts. Preview: ${url}. Point your domain to your deployment and configure HTTPS and a reverse proxy to this preview path before using https://${docsCustomDomain.trim()}.` : `Docs published: ${url}`);
                    }); }}
                  >
                    Publish Branded Docs Hub
                  </Button>
                </div>
              </div>
              {docsShareUrl && (
                <div className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                  <a href={docsShareUrl} target="_blank" rel="noreferrer" className="font-mono text-xs text-[var(--pp-accent)] underline">
                    {docsShareUrl}
                  </a>
                  <Button size="sm" variant="secondary" onClick={() => window.open(docsShareUrl, '_blank')}>
                    Open Portal
                  </Button>
                </div>
              )}
            </div>
          ) : null}

          {tab === 'deps' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
                <div>
                  <div className="font-semibold text-[var(--pp-text)]">Variable Dependency Graph (Blast-Radius Map)</div>
                  <div className="text-[11px] text-[var(--pp-text-muted)]">
                    Shows which requests produce variables via scripts and which downstream requests consume them.
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                    const g = await postpeckerApi.getCollectionDependencyGraph(collection.id);
                    setDepGraph(g);
                  }); }}
                >
                  Analyze Dependencies
                </Button>
              </div>
              {depGraph && (
                <div className="space-y-3">
                  {depGraph.orphanedConsumers.length > 0 && (
                    <div className="rounded border border-[var(--pp-warning)]/40 bg-[var(--pp-warning-bg)] p-2.5 text-xs">
                      <div className="font-semibold text-[var(--pp-warning)]">
                        Orphaned Variables (consumed without a producer in collection):
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {depGraph.orphanedConsumers.map((o) => (
                          <span
                            key={o.variable}
                            className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] text-[var(--pp-warning)]"
                          >
                            {`{{${o.variable}}}`} ({o.requestIds.length} req)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {depGraph.edges.map((e, idx) => {
                      const from = depGraph.nodes.find((n) => n.requestId === e.fromRequestId);
                      const to = depGraph.nodes.find((n) => n.requestId === e.toRequestId);
                      return (
                        <div
                          key={`${e.fromRequestId}-${e.toRequestId}-${e.variable}-${idx}`}
                          className="flex flex-wrap items-center gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[var(--pp-text)]">{from?.name ?? e.fromRequestId}</span>
                          <span className="rounded bg-[var(--pp-success-bg)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--pp-success)]">
                            sets {`{{${e.variable}}}`}
                          </span>
                          <span className="text-[var(--pp-text-muted)]">→</span>
                          <span className="font-semibold text-[var(--pp-text)]">{to?.name ?? e.toRequestId}</span>
                        </div>
                      );
                    })}
                    {depGraph.edges.length === 0 && (
                      <div className="text-xs text-[var(--pp-text-muted)]">
                        No script-to-request variable edges found yet. Use pm.environment.set(...) or pm.collectionVariables.set(...) to link requests.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {tab === 'general' ? (
            <div className="space-y-3">
              <CollectionCiStarter collectionId={collection.id} />
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Collection Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
                />
              </label>

              <div className="space-y-2 border-t border-[var(--pp-border)] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const colReqs = requests.filter((r) => r.collectionId === collection.id);
                      const unapproved = colReqs.filter(
                        (r) => !r.scripts.preRequest.approved || !r.scripts.postResponse.approved,
                      );
                      await Promise.all(
                        unapproved.map((r) =>
                          postpeckerApi.updateRequest(r.id, {
                            scripts: {
                              preRequest: { ...r.scripts.preRequest, approved: true },
                              postResponse: { ...r.scripts.postResponse, approved: true },
                            },
                          }),
                        ),
                      );
                      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                      setBulkNote(`Approved scripts on ${unapproved.length} request(s).`);
                    }); }}
                  >
                    Approve All Scripts
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.exportCollection(collection.id, 'openapi-3');
                      setExportPreview(JSON.stringify(res.document, null, 2));
                    }); }}
                  >
                    Export OpenAPI 3.0
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const forked = await postpeckerApi.forkCollection(collection.id, activeWorkspaceId);
                      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                      setBulkNote(`Forked as "${forked.name}".`);
                    }); }}
                  >
                    Fork Collection
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.exportCollection(collection.id, 'postman-v2.1');
                      setExportPreview(JSON.stringify(res.document, null, 2));
                    }); }}
                  >
                    Export Postman v2.1
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.scanCollectionSecrets(collection.id);
                      setScanFindings(res.findings);
                    }); }}
                  >
                    Scan Secrets
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.lintCollectionGovernance(collection.id);
                      setGovernanceResult(res);
                    }); }}
                  >
                    Governance Lint
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      await postpeckerApi.publishToCatalog(collection.id);
                      setBulkNote('Published collection to Private API Network Catalog.');
                    }); }}
                  >
                    Publish to Catalog
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                      const res = await postpeckerApi.listCollectionPrs(collection.id);
                      setPrs(res.items);
                    }); }}
                  >
                    Pull Requests
                  </Button>
                  {collections.length >= 2 ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                        const target = collections.find((c) => c.id !== collection.id);
                        if (!target) return;
                        await postpeckerApi.createCollectionPr(collection.id, {
                          targetCollectionId: target.id,
                          title: `Merge ${collection.name} into ${target.name}`,
                        });
                        const res = await postpeckerApi.listCollectionPrs(collection.id);
                        setPrs(res.items);
                        setBulkNote(`Created Pull Request into "${target.name}".`);
                      }); }}
                    >
                      Open PR
                    </Button>
                  ) : null}
                  <label className="inline-flex cursor-pointer items-center rounded border border-[var(--pp-border)] px-2.5 py-1 text-xs font-medium text-[var(--pp-text)] hover:bg-[var(--pp-surface-elevated)]">
                    Refresh OpenAPI
                    <input
                      type="file"
                      accept=".json,.yaml,.yml"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          setError(null);
                          const text = await file.text();
                          setRefreshContent(text);
                          const diff = await postpeckerApi.refreshCollection(collection.id, {
                            content: text,
                            apply: false,
                          });
                          setRefreshDiff(diff);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Refresh preview failed');
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {refreshDiff ? (
                  <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--pp-text)]">
                        OpenAPI Refresh Preview: +{refreshDiff.added.length} added · ~{refreshDiff.updated.length} updated · -{refreshDiff.removed.length} missing · {refreshDiff.unchangedCount} unchanged
                      </span>
                      <details className="basis-full"><summary className="cursor-pointer py-2">Review changed requests and saved checks</summary><p className="mb-2 text-[var(--pp-text-muted)]">Apply updates the listed request fields. Existing authentication and scripts are preserved. Rerun changed requests and any flows that depend on them; this is not a full OpenAPI compatibility analysis.</p><ul className="space-y-2">{refreshDiff.updated.map((request) => <li key={request.id}><strong>{request.method} {request.name}</strong><div>Changed: {request.changes.join(', ')} · {request.hasPostResponseScript ? 'post-response script present' : 'no post-response script'} · {request.exampleCount} saved example(s)</div></li>)}{refreshDiff.removed.map((request) => <li key={request.id}><strong>{request.method} {request.name}</strong> — missing from the new specification; retained unless removal is explicitly requested.</li>)}{refreshDiff.updated.length === 0 && refreshDiff.removed.length === 0 && <li>No existing requests need a regression review.</li>}</ul></details>
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setRefreshDiff(null)}>
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                            try {
                              await postpeckerApi.refreshCollection(collection.id, {
                                content: refreshContent,
                                apply: true,
                              });
                              setRefreshDiff(null);
                              setRefreshContent('');
                              queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                              setBulkNote('Refreshed collection from OpenAPI spec.');
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Failed to apply refresh');
                            }
                          }); }}
                        >
                          Apply Refresh
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
                {governanceResult ? (
                  <div className="space-y-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 text-[11px]">
                    <div className="font-semibold text-[var(--pp-text)]">
                      Governance Score: {governanceResult.score} / 100 ({governanceResult.findings.length} findings)
                    </div>
                    {governanceResult.findings.slice(0, 8).map((f, idx) => (
                      <div key={idx} className="text-[var(--pp-text-muted)]">
                        [{f.severity.toUpperCase()} · {f.rule}] {f.location}: {f.message}
                      </div>
                    ))}
                  </div>
                ) : null}
                {joinedMembersQuery.data ? (
                  <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 text-[11px]">
                    <div className="font-semibold text-[var(--pp-text)]">
                      Joined Users (View-Only Access) ({joinedMembersQuery.data.items.length})
                    </div>
                    {joinedMembersQuery.data.items.length === 0 ? (
                      <div className="text-[var(--pp-text-muted)]">
                        No external users have joined this collection via invite code yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--pp-border)]">
                        {joinedMembersQuery.data.items.map((jm) => (
                          <div key={jm.userId} className="flex items-center justify-between gap-2 py-1.5">
                            <div>
                              <span className="font-medium text-[var(--pp-text)]">{jm.displayName}</span>
                              <span className="ml-2 text-[var(--pp-text-muted)]">{jm.email}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-[var(--pp-text-muted)]">
                                Joined {new Date(jm.joinedAt).toLocaleDateString()}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                                  await postpeckerApi.removeCollectionJoinedMember(collection.id, jm.userId);
                                  queryClient.invalidateQueries({
                                    queryKey: ['collection-joined-members', collection.id],
                                  });
                                }); }}
                              >
                                Remove
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
                {prs ? (
                  <div className="space-y-1.5 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 text-[11px]">
                    <div className="font-semibold text-[var(--pp-text)]">Pull Requests ({prs.length})</div>
                    {prs.length === 0 ? (
                      <div className="text-[var(--pp-text-muted)]">No pull requests for this collection.</div>
                    ) : (
                      prs.map((pr) => (
                        <div key={pr.id} className="space-y-2 rounded bg-[var(--pp-surface)] p-3">
                          <span className="truncate text-[var(--pp-text)]">
                            {pr.title} ({pr.status}) · +{pr.diff.added.length} ~{pr.diff.modified.length} -{pr.diff.removed.length}
                          </span>
                          <div className="space-y-2 text-xs text-[var(--pp-text-muted)]">
                            <p>{pr.approvals.length} independent approvals · Reported CI: {pr.ci.status}</p>
                            {pr.ci.url ? <a href={pr.ci.url} target="_blank" rel="noreferrer" className="text-[var(--pp-accent)] underline">Open CI report</a> : null}
                            <p>Target-only requests are retained during merge.</p>
                            {pr.diff.modified.map((item, index) => <p key={index}>{item.method} {item.name}: {item.changes?.join(', ') || 'Request changed'}</p>)}
                            {pr.comments.map(comment => <p key={comment.id} className="break-words">{comment.email}: {comment.text}</p>)}
                          </div>
                          {pr.status === 'open' ? <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="ghost" onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => { await postpeckerApi.approveCollectionPr(pr.id); setPrs((await postpeckerApi.listCollectionPrs(collection.id)).items); }); }}>Approve review</Button>
                            <Button size="sm" variant="ghost" onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => { const text = await uiPrompt('Review comment'); if (!text?.trim()) return; await postpeckerApi.commentCollectionPr(pr.id, text); setPrs((await postpeckerApi.listCollectionPrs(collection.id)).items); }); }}>Add comment</Button>
                            <Button size="sm" variant="ghost" onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => { const status = await uiPrompt('Record CI status: pending, passed or failed'); if (!['pending', 'passed', 'failed'].includes(status || '')) return; const url = await uiPrompt('HTTPS CI report URL (optional)'); if (url === null) return; await postpeckerApi.recordCollectionPrCi(pr.id, { status: status as 'pending' | 'passed' | 'failed', url: url.trim() || undefined }); setPrs((await postpeckerApi.listCollectionPrs(collection.id)).items); }); }}>Record CI result</Button>
                          </div> : null}
                          {pr.status === 'open' ? (
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={!pr.approvals.length || pr.ci.status === 'pending' || pr.ci.status === 'failed'}
                              onClick={() => { if (!remoteAction.isPending) remoteAction.mutate(async () => {
                                await postpeckerApi.mergeCollectionPr(pr.id);
                                const next = await postpeckerApi.listCollectionPrs(collection.id);
                                setPrs(next.items);
                                queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                              }); }}
                            >
                              Merge reviewed changes
                            </Button>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
                {scanFindings !== null ? (
                  scanFindings.length === 0 ? (
                    <p className="text-[11px] text-[var(--pp-success)]">No secret leaks detected.</p>
                  ) : (
                    <div className="space-y-1 rounded border border-[var(--pp-warning)]/40 bg-[var(--pp-warning-bg)] p-2 text-[11px] text-[var(--pp-warning)]">
                      <div className="font-semibold">
                        {scanFindings.length} potential secret{scanFindings.length === 1 ? '' : 's'} detected:
                      </div>
                      {scanFindings.map((f, idx) => (
                        <div key={`${f.location}-${idx}`} className="font-mono">
                          [{f.kind}] {f.location}: {f.snippet}
                        </div>
                      ))}
                    </div>
                  )
                ) : null}
                {exportPreview ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[var(--pp-text-muted)]">Spec Editor &amp; Docs Preview</span>
                      <Button size="sm" variant="ghost" onClick={() => setDocsView((d) => !d)}>
                        {docsView ? 'Show Raw Spec' : 'API Docs Preview'}
                      </Button>
                    </div>
                    {docsView ? (
                      <div className="max-h-48 space-y-2 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">
                        {(() => {
                          try {
                            const spec = JSON.parse(exportPreview) as {
                              info?: { title?: string };
                              paths?: Record<string, Record<string, { summary?: string; description?: string }>>;
                            };
                            const entries = Object.entries(spec.paths ?? {});
                            return entries.length === 0 ? (
                              <p className="text-[var(--pp-text-muted)]">No paths in OpenAPI spec.</p>
                            ) : (
                              entries.map(([path, methods]) =>
                                Object.entries(methods).map(([m, op]) => (
                                  <div key={`${m}:${path}`} className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                                    <div className="flex items-center gap-2 font-mono text-[11px]">
                                      <span className="font-bold uppercase text-[var(--pp-accent)]">{m}</span>
                                      <span className="text-[var(--pp-text)]">{path}</span>
                                    </div>
                                    {op.summary ? <div className="mt-0.5 text-[11px] text-[var(--pp-text-muted)]">{op.summary}</div> : null}
                                  </div>
                                )),
                              )
                            );
                          } catch {
                            return <p className="text-[var(--pp-danger)]">Invalid JSON in spec editor</p>;
                          }
                        })()}
                      </div>
                    ) : (
                      <textarea
                        rows={8}
                        aria-label="OpenAPI spec editor"
                        value={exportPreview}
                        onChange={(e) => setExportPreview(e.target.value)}
                        className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
                      />
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {bulkNote ? (
            <div role="status" className="rounded border border-[var(--pp-success)]/35 bg-[var(--pp-success-bg)] px-3 py-1.5 text-[var(--pp-success)]">
              {bulkNote}
            </div>
          ) : null}

          {remoteAction.isPending ? <p role="status" className="text-sm text-[var(--pp-text-muted)]">Completing action…</p> : null}
          {error ? (
            <div role="alert" className="rounded border border-[var(--pp-danger)]/40 bg-[var(--pp-danger-bg)] px-3 py-1.5 text-[var(--pp-danger)]">
              {error}
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--pp-border)] bg-[var(--pp-surface)] px-5 py-3">
          {!embedded ? (
            <Button variant="ghost" onClick={closeEditor}>
              Cancel
            </Button>
          ) : null}
          <Button variant="primary" disabled={saveMutation.isPending || isReadOnly || !isDirty} onClick={() => saveMutation.mutate()}>
            {isReadOnly ? 'View Only' : saveMutation.isPending ? 'Saving…' : 'Save Collection'}
          </Button>
        </div>
      </div>
    </div>
  );
}
