import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, RefreshCw, Trash2, Webhook, X } from 'lucide-react';
import { Badge, Button, StatusState } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { API_TEMPLATES, buildTemplateContent, templateOperationId } from '../api/catalog-templates.js';

interface WebhookModalProps {
  open: boolean;
  onClose: () => void;
}

export function WebhookModal({ open, onClose }: WebhookModalProps) {
  const { activeWorkspaceId, sessionToken, userRole } = useAppStore();
  const [token, setToken] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const canManage = ['OWNER', 'ADMIN', 'EDITOR'].includes(userRole ?? '');
  const canReplay = canManage || userRole === 'TESTER';
  const [replayTarget, setReplayTarget] = useState('http://localhost:3000/webhooks');
  const [replayNote, setReplayNote] = useState<string | null>(null);
  const eventsQuery = useQuery({
    queryKey: ['webhook-events', activeWorkspaceId, token],
    queryFn: () => postpeckerApi.listWebhookEvents(token),
    enabled: open && Boolean(token.trim()),
  });

  useEffect(() => { setToken(''); setReplayNote(null); setActionError(null); }, [activeWorkspaceId, sessionToken]);
  async function perform<T>(operation: () => Promise<T>, success: (result: T) => void) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setActionError(null); setReplayNote(null);
    const currentScope = () => { const state = useAppStore.getState(); return state.sessionToken === sessionToken && state.activeWorkspaceId === activeWorkspaceId; };
    try { const result = await operation(); if (currentScope()) success(result); }
    catch (error) { if (currentScope()) setActionError(error instanceof Error ? error.message : 'Webhook operation failed. Try again.'); }
    finally { busyRef.current = false; setBusy(false); }
  }
  if (!open) return null;
  const hookUrl = token.trim() ? postpeckerApi.webhookCaptureUrl(token.trim()) : '';

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      aria-modal="true"
      aria-label="Webhook Catcher Inspector"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col space-y-4 overflow-y-auto rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Webhook className="h-4 w-4 text-[var(--pp-accent)]" />
            <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">Webhook &amp; Callback Inspector</h2>
          </div>
          <button
            type="button"
            aria-label="Close webhook inspector"
            onClick={onClose}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste a team capture token"
            aria-label="Capture token"
            disabled={busy}
            className="w-36 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
          />
          <code className="min-w-0 flex-1 truncate rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pp-text-muted)]">
            {hookUrl}
          </code>
          {canManage ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void perform(() => postpeckerApi.registerWebhook(activeWorkspaceId), result => setToken(result.token))}>Create capture</Button> : null}
          <Button size="sm" variant="secondary" disabled={!token.trim() || busy} onClick={() => navigator.clipboard?.writeText(hookUrl)}>
            <Copy className="h-3 w-3" /> Copy
          </Button>
          <Button size="sm" variant="ghost" disabled={!token.trim() || busy} onClick={() => void eventsQuery.refetch()}>
            <RefreshCw className="h-3 w-3" /> Refresh
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!token.trim() || busy || !canManage}
            onClick={() => void perform(() => postpeckerApi.clearWebhookEvents(token), () => { void eventsQuery.refetch(); })}
          >
            <Trash2 className="h-3 w-3 text-[var(--pp-danger)]" /> Clear
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[var(--pp-text-muted)]">Replay Target URL:</span>
          <input
            type="url"
            value={replayTarget}
            onChange={(e) => setReplayTarget(e.target.value)}
            className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
          />
        </div>
        <p className="m-0 text-xs text-[var(--pp-text-muted)]">Captures belong to this workspace, expire after one hour and reset when the backend restarts. Replay sends content headers without captured credentials and does not follow redirects.</p>
        {actionError || eventsQuery.error ? <div role="alert" className="text-xs text-[var(--pp-danger)]">{actionError || (eventsQuery.error instanceof Error ? eventsQuery.error.message : 'Unable to load captured events.')}</div> : null}
        {replayNote ? <div className="rounded bg-[var(--pp-success-bg)] p-2 text-xs text-[var(--pp-success)]">{replayNote}</div> : null}

        <div className="space-y-2 text-xs">
          {!eventsQuery.isError && (eventsQuery.data?.items ?? []).length === 0 ? (
            <StatusState
              kind="empty"
              title="No webhook events captured yet"
              description={token.trim() ? "Send a request to the capture URL, then refresh to inspect it." : "Create a capture or paste a token from your team to inspect its requests."}
            />
          ) : (
            eventsQuery.data?.items.map((ev) => (
              <div key={ev.id} className="space-y-1.5 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="info">{ev.method}</Badge>
                    <span className="text-[10px] text-[var(--pp-text-muted)]">{ev.receivedAt}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy || !canReplay}
                    onClick={() => void perform(() => postpeckerApi.replayWebhookEvent(token, ev.id, replayTarget), res => setReplayNote(`Replay received HTTP ${res.statusCode} (${res.durationMs} ms)`))}
                  >
                    Replay
                  </Button>
                </div>
                <pre className="m-0 max-h-32 overflow-auto font-mono text-[11px] text-[var(--pp-text)]">
                  {ev.body || '(empty body)'}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

interface CatalogModalProps {
  open: boolean;
  onClose: () => void;
}

export function CatalogModal({ open, onClose }: CatalogModalProps) {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, sessionToken, userRole } = useAppStore();
  const [source, setSource] = useState<'templates' | 'published'>('templates');
  const [search, setSearch] = useState(''), [category, setCategory] = useState('All');
  const [selectedId, setSelectedId] = useState('local-health');
  const [baseUrl, setBaseUrl] = useState('http://localhost:3000'), [resourcePath, setResourcePath] = useState('/items'), [collectionName, setCollectionName] = useState('');
  const [selectedOperations, setSelectedOperations] = useState<string[]>([]);
  const [openFirst, setOpenFirst] = useState(true), [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => { try { const value: unknown = JSON.parse(localStorage.getItem('silkkite:catalog-favorites') || '[]'); return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && API_TEMPLATES.some(template => template.id === item)) : []; } catch { return []; } });
  const [error, setError] = useState('');
  useEffect(() => { setError(''); setSearch(''); setBaseUrl('http://localhost:3000'); setSelectedId('local-health'); setSource('templates'); setCategory('All'); }, [sessionToken, activeWorkspaceId]);
  useEffect(() => { setSelectedOperations(API_TEMPLATES.find(item => item.id === selectedId)?.operations.map(templateOperationId) ?? []); setCollectionName(''); setError(''); }, [selectedId]);
  const canEdit = ['OWNER', 'ADMIN', 'EDITOR'].includes(userRole || '');
  const catalogQuery = useQuery({ queryKey: ['catalog', sessionToken], queryFn: postpeckerApi.listCatalog, enabled: open && Boolean(sessionToken) });
  const previewQuery = useQuery({ queryKey: ['catalog-preview', sessionToken, selectedId], queryFn: () => postpeckerApi.previewCatalog(selectedId), enabled: open && source === 'published' && Boolean(selectedId && sessionToken) });
  const template = source === 'templates' ? API_TEMPLATES.find(item => item.id === selectedId) : undefined;
  const published = source === 'published' ? catalogQuery.data?.items.find(item => item.collectionId === selectedId) : undefined;
  const entries = source === 'templates' ? API_TEMPLATES.map(item => ({ id: item.id, name: item.name, description: item.description, count: item.operations.length, category: item.category })) : (catalogQuery.data?.items ?? []).map(item => ({ id: item.collectionId, name: item.name, description: `${item.description} ${item.owner} ${item.tags?.join(' ') || ''}`, count: item.requestCount, category: 'Team APIs' }));
  const filtered = entries.filter(item => `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(search.toLowerCase()) && (source !== 'templates' || (category === 'All' || item.category === category) && (!onlyFavorites || favorites.includes(item.id))));
  const toggleFavorite = (id: string) => { const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id]; setFavorites(next); try { localStorage.setItem('silkkite:catalog-favorites', JSON.stringify(next)); } catch { setError('Favorites could not be saved on this device. You can still use every template.'); } };
  const options = { name: collectionName, resourcePath, selectedOperations };
  const importMutation = useMutation({
    mutationFn: async (input: { workspaceId: string; token: string | null; templateId?: string; collectionId?: string; content?: string; openFirst: boolean }) => {
      const collectionId = input.templateId ? (await postpeckerApi.commitImport({ workspaceId: input.workspaceId, format: 'openapi-3', content: input.content! })).collectionId : (await postpeckerApi.importCatalog(input.collectionId!, input.workspaceId)).id;
      if (!collectionId) throw new Error('The API did not create a collection.');
      const first = input.openFirst ? (await postpeckerApi.listWorkspaceTree(input.workspaceId)).requests.find(request => request.collectionId === collectionId) : undefined;
      return { collectionId, first };
    },
    onSuccess: ({ collectionId, first }, input) => {
      if (useAppStore.getState().sessionToken !== input.token) return;
      void queryClient.invalidateQueries({ queryKey: ['workspace-tree', input.workspaceId] });
      if (useAppStore.getState().activeWorkspaceId === input.workspaceId) {
        useAppStore.getState().setSidebarTab('collections');
        if (first) useAppStore.getState().openRequestTab(first); else useAppStore.getState().openCollectionTab(collectionId);
        onClose();
      }
    }, onError: err => setError(err instanceof Error ? err.message : 'Could not import this API.'),
  });
  const unpublishMutation = useMutation({ mutationFn: postpeckerApi.unpublishCatalog, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['catalog', sessionToken] }); setSelectedId(''); }, onError: err => setError(err instanceof Error ? err.message : 'Could not unpublish this API.') });
  const content = () => buildTemplateContent(template!.id, baseUrl, options);
  const download = () => { try { const blob = new Blob([content()], { type: 'application/json' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${template!.id}.openapi.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (err) { setError(err instanceof Error ? err.message : 'Could not prepare this template.'); } };
  if (!open) return null;
  const input = 'w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm';
  return <div onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label="API Catalog" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6">
    <div className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-[var(--pp-surface)] text-[var(--pp-text)] shadow-2xl">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--pp-border)] p-4"><div><h2 className="m-0 text-lg font-semibold">API Catalog</h2><p className="mt-1 text-xs text-[var(--pp-text-muted)]">Start with a reusable workflow or an API published by your team. All templates are free.</p></div><button type="button" aria-label="Close Catalog" onClick={onClose} className="rounded p-2 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"><X className="h-4 w-4" /></button></header>
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--pp-border)] p-3">
        {(['templates', 'published'] as const).map(value => <Button size="sm" variant={source === value ? 'primary' : 'ghost'} key={value} aria-pressed={source === value} onClick={() => { setSource(value); setSelectedId(value === 'templates' ? API_TEMPLATES[0]!.id : catalogQuery.data?.items[0]?.collectionId || ''); setError(''); }}>{value === 'templates' ? 'Starter templates' : 'Team APIs'}</Button>)}
        <input aria-label="Search Catalog" placeholder="Search workflows, authentication, uploads…" value={search} onChange={event => setSearch(event.target.value)} className="min-w-40 flex-1 rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm" />
        {source === 'templates' ? <><select aria-label="Template category" value={category} onChange={event => setCategory(event.target.value)} className="rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm">{['All', ...new Set(API_TEMPLATES.map(item => item.category))].map(value => <option key={value}>{value}</option>)}</select><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={onlyFavorites} onChange={event => setOnlyFavorites(event.target.checked)} />Favorites</label></> : null}
      </div>
      {source === 'published' && catalogQuery.data?.imports?.some(item => item.updateAvailable) ? <div className="border-b border-[var(--pp-border)] px-4 py-2 text-xs text-[var(--pp-warning)]">Updated source APIs are available. Imported collections remain independent copies.{catalogQuery.data.imports.filter(item => item.updateAvailable).map(item => <button type="button" key={item.collectionId} onClick={() => setSelectedId(item.sourceId)} className="ml-2 underline">{item.collectionName}: {item.importedVersion} → {item.currentVersion}</button>)}</div> : null}
      <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[280px_minmax(0,1fr)] md:overflow-hidden">
        <div className="space-y-2 border-b border-[var(--pp-border)] p-3 md:overflow-y-auto md:border-r md:border-b-0">
          <label className="block md:hidden"><span className="sr-only">Choose API</span><select aria-label="Choose Catalog API" className={input} value={filtered.some(item => item.id === selectedId) ? selectedId : ''} onChange={event => setSelectedId(event.target.value)}><option value="">Choose an API</option>{filtered.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="hidden space-y-1 md:block">{source === 'published' && catalogQuery.isPending ? <StatusState kind="loading" title="Loading team APIs…" /> : source === 'published' && catalogQuery.isError ? <StatusState kind="error" title="Could not load team APIs" description={catalogQuery.error.message} /> : !filtered.length ? <StatusState kind="empty" title="No matching APIs" description="Try a different search, category or favorites filter." /> : filtered.map(item => <button type="button" key={item.id} onClick={() => setSelectedId(item.id)} className={`w-full rounded-md p-3 text-left ${selectedId === item.id ? 'bg-[var(--sk-selected)]' : 'hover:bg-[var(--pp-surface-elevated)]'}`}><span className="block text-sm font-semibold">{item.name}</span><span className="mt-1 block text-xs leading-relaxed text-[var(--pp-text-muted)]">{item.description}</span><span className="mt-2 block text-xs text-[var(--pp-text-muted)]">{item.category} · {item.count} requests</span></button>)}</div>
        </div>
        <div className="min-w-0 space-y-4 p-4 md:overflow-y-auto">
          {!template && !published ? <StatusState kind="empty" title="Choose an API to preview" description="Review the requests and setup before importing. Nothing runs automatically." /> : <>
            <div className="flex items-start justify-between gap-3"><div><h3 className="m-0 text-lg font-semibold">{template?.name ?? published?.name}</h3><p className="mt-2 text-sm leading-relaxed text-[var(--pp-text-muted)]">{template?.description ?? published?.description}</p></div>{template ? <Button size="sm" variant="ghost" aria-pressed={favorites.includes(template.id)} onClick={() => toggleFavorite(template.id)}>{favorites.includes(template.id) ? 'Unfavorite' : 'Favorite'}</Button> : null}</div>
            {template ? <>
              <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm"><span>Collection name</span><input aria-label="Template collection name" placeholder={template.name} value={collectionName} maxLength={200} onChange={event => setCollectionName(event.target.value)} className={input} /></label><label className="space-y-1 text-sm"><span>API base URL</span><input aria-label="Template base URL" type="url" value={baseUrl} onChange={event => setBaseUrl(event.target.value)} className={`${input} font-mono`} /></label>{template.operations.some(operation => operation.path.startsWith('/items')) ? <label className="space-y-1 text-sm"><span>Resource path</span><input aria-label="Template resource path" value={resourcePath} onChange={event => setResourcePath(event.target.value)} placeholder="/items" className={`${input} font-mono`} /></label> : null}</div>
              <div className="space-y-1 text-xs text-[var(--pp-text-muted)]"><p className="font-medium text-[var(--pp-text)]">Setup checklist</p>{template.requirements.map(item => <p key={item}>{item}</p>)}<p>Example paths and payloads need to match your API. Set credential variables after import; templates contain no credentials. Use Local Agent for localhost APIs.</p></div>
              <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="m-0 text-sm font-medium">Operations ({selectedOperations.length}/{template.operations.length})</h4><Button size="sm" variant="ghost" onClick={() => setSelectedOperations(selectedOperations.length === template.operations.length ? [] : template.operations.map(templateOperationId))}>{selectedOperations.length === template.operations.length ? 'Clear selection' : 'Select all'}</Button></div>
                <div className="divide-y divide-[var(--pp-border)]">{template.operations.map(operation => { const id = templateOperationId(operation); return <div key={id} className="space-y-2 py-3"><label className="flex items-center gap-3 text-sm"><input type="checkbox" aria-label={`Include ${id}`} checked={selectedOperations.includes(id)} onChange={event => setSelectedOperations(current => event.target.checked ? [...current, id] : current.filter(item => item !== id))} /><Badge tone={operation.method === 'DELETE' ? 'danger' : 'info'}>{operation.method}</Badge><code className="min-w-0 break-all text-xs">{operation.path.replace(/^\/items(?=\/|$)/, resourcePath)}</code><span className="ml-auto text-xs text-[var(--pp-text-muted)]">{operation.name}</span></label>{operation.body ? <details className="pl-7 text-xs text-[var(--pp-text-muted)]"><summary className="cursor-pointer">Body · {operation.body.mime}</summary><pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-[var(--pp-bg)] p-2">{JSON.stringify(operation.body.example ?? operation.body.schema, null, 2)}</pre></details> : null}</div>; })}</div>
              </div>
              {template.operations.some(operation => selectedOperations.includes(templateOperationId(operation)) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(operation.method)) ? <p className="text-xs text-[var(--pp-warning)]">Some selected operations change data when sent. Import creates drafts and sends no requests.</p> : null}
            </> : previewQuery.isPending ? <StatusState kind="loading" title="Loading API preview…" /> : previewQuery.isError ? <StatusState kind="error" title="Could not preview this API" description={previewQuery.error.message} /> : <>
              <p className="text-xs text-[var(--pp-text-muted)]">Published by {published?.publishedBy}. Import creates an independent copy including saved authentication and variables. Preview values are hidden.</p>
              <div className="divide-y divide-[var(--pp-border)]">{previewQuery.data?.requests.map((request, index) => <div key={index} className="flex flex-wrap items-center gap-3 py-3 text-sm"><Badge tone="info">{request.method}</Badge><span>{request.name}</span><span className="text-xs text-[var(--pp-text-muted)]">{request.bodyMode} body · {request.authType} auth</span></div>)}</div>
              {previewQuery.data?.variables.length ? <div className="space-y-2 text-sm"><h4 className="m-0 font-medium">Variables to review</h4>{previewQuery.data.variables.map(variable => <div key={variable.key} className="flex flex-wrap gap-2"><code>{variable.key}</code><span className="text-xs text-[var(--pp-text-muted)]">{variable.isSecret ? 'Secret value hidden' : 'Value hidden'}</span></div>)}</div> : null}
            </>}
            {published ? <p className="text-xs text-[var(--pp-text-muted)]">{published.lifecycle} · v{published.version} · Owner: {published.owner || published.publishedBy}{published.tags?.length ? ` · ${published.tags.join(', ')}` : ''}</p> : null}
            {published && canEdit ? <CatalogPublicationSettings key={published.collectionId} entry={published} /> : null}
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={openFirst} onChange={event => setOpenFirst(event.target.checked)} />Open the first request after import</label>
            {error ? <p role="alert" className="text-sm text-[var(--pp-danger)]">{error}</p> : null}
            {!canEdit ? <p className="text-xs text-[var(--pp-text-muted)]">An Editor role or higher is required to import collections.</p> : null}
            <div className="flex flex-wrap gap-2 border-t border-[var(--pp-border)] pt-4"><Button size="sm" variant="primary" disabled={!canEdit || !activeWorkspaceId || importMutation.isPending || source === 'templates' && !selectedOperations.length || source === 'published' && !previewQuery.data} onClick={() => { try { setError(''); importMutation.mutate({ workspaceId: activeWorkspaceId, token: sessionToken, templateId: template?.id, collectionId: published?.collectionId, content: template ? content() : undefined, openFirst }); } catch (err) { setError(err instanceof Error ? err.message : 'Review the template settings.'); } }}>{importMutation.isPending ? 'Importing…' : template ? 'Use template in workspace' : 'Import copy to workspace'}</Button>{template ? <Button size="sm" variant="ghost" onClick={download} disabled={!selectedOperations.length}>Download OpenAPI</Button> : null}{published && canEdit ? <Button size="sm" variant="ghost" disabled={unpublishMutation.isPending} onClick={() => unpublishMutation.mutate(published.collectionId)}>Unpublish</Button> : null}</div>
          </>}
        </div>
      </div>
    </div>
  </div>;
}

function CatalogPublicationSettings({ entry }: { entry: { collectionId: string; owner: string; lifecycle: 'draft' | 'active' | 'deprecated'; version: string; tags: string[] } }) {
  const queryClient = useQueryClient();
  const [owner, setOwner] = useState(entry.owner || ''), [lifecycle, setLifecycle] = useState(entry.lifecycle || 'active'), [version, setVersion] = useState(entry.version || '1.0.0'), [tags, setTags] = useState((entry.tags || []).join(', '));
  const [note, setNote] = useState('');
  const save = useMutation({ mutationFn: () => postpeckerApi.publishToCatalog(entry.collectionId, { owner, lifecycle, version, tags: tags.split(',').map(tag => tag.trim()).filter(Boolean) }), onSuccess: () => { setNote('Publication metadata saved.'); void queryClient.invalidateQueries({ queryKey: ['catalog'] }); } });
  const input = 'w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm';
  return <details className="border-t border-[var(--pp-border)] pt-3 text-sm"><summary className="cursor-pointer font-medium">Manage publication</summary><form className="mt-3 space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }}><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1"><span>API owner</span><input aria-label="Catalog API owner" value={owner} maxLength={200} onChange={event => setOwner(event.target.value)} className={input} /></label><label className="space-y-1"><span>Lifecycle</span><select aria-label="Catalog API lifecycle" value={lifecycle} onChange={event => setLifecycle(event.target.value as typeof lifecycle)} className={input}><option value="draft">Draft</option><option value="active">Active</option><option value="deprecated">Deprecated</option></select></label><label className="space-y-1"><span>Version</span><input aria-label="Catalog API version" value={version} required maxLength={50} onChange={event => setVersion(event.target.value)} className={input} /></label><label className="space-y-1"><span>Tags (comma separated)</span><input aria-label="Catalog API tags" value={tags} onChange={event => setTags(event.target.value)} className={input} /></label></div>{save.isError ? <p role="alert" className="text-[var(--pp-danger)]">{save.error.message}</p> : null}{note ? <p role="status" className="text-[var(--pp-success)]">{note}</p> : null}<Button type="submit" size="sm" disabled={save.isPending}>Save publication</Button></form></details>;
}
