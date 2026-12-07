import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Globe, RefreshCw, Trash2, Webhook, X } from 'lucide-react';
import { Badge, Button, StatusState } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { API_TEMPLATES, buildTemplateContent } from '../api/catalog-templates.js';

interface WebhookModalProps {
  open: boolean;
  onClose: () => void;
}

export function WebhookModal({ open, onClose }: WebhookModalProps) {
  const [token, setToken] = useState('dev-hook-1');
  const [replayTarget, setReplayTarget] = useState('http://localhost:3000/webhooks');
  const [replayNote, setReplayNote] = useState<string | null>(null);
  const eventsQuery = useQuery({
    queryKey: ['webhook-events', token],
    queryFn: () => postpeckerApi.listWebhookEvents(token),
    enabled: open && Boolean(token.trim()),
  });

  if (!open) return null;

  const hookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/v1/hooks/${encodeURIComponent(token.trim())}`
      : `/api/v1/hooks/${encodeURIComponent(token.trim())}`;

  return (
    <div
      role="dialog"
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
            placeholder="hook-token"
            className="w-36 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
          />
          <code className="min-w-0 flex-1 truncate rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1 font-mono text-[11px] text-[var(--pp-text-muted)]">
            {hookUrl}
          </code>
          <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(hookUrl)}>
            <Copy className="h-3 w-3" /> Copy
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void eventsQuery.refetch()}>
            <RefreshCw className="h-3 w-3" /> Refresh
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await postpeckerApi.clearWebhookEvents(token);
              void eventsQuery.refetch();
            }}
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
        {replayNote ? <div className="rounded bg-emerald-500/15 p-2 text-xs text-[var(--pp-success)]">{replayNote}</div> : null}

        <div className="space-y-2 text-xs">
          {(eventsQuery.data?.items ?? []).length === 0 ? (
            <StatusState
              kind="empty"
              title="No webhook events captured yet"
              description="Send any HTTP request to the webhook URL above and click Refresh to inspect it."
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
                    onClick={async () => {
                      const res = await postpeckerApi.replayWebhookEvent(token, ev.id, replayTarget);
                      setReplayNote(`Replayed to ${replayTarget} -> HTTP ${res.statusCode} (${res.durationMs} ms)`);
                    }}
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
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('local-health');
  const [baseUrl, setBaseUrl] = useState('http://localhost:3000');
  const [error, setError] = useState('');
  useEffect(() => { setError(''); setSearch(''); setBaseUrl('http://localhost:3000'); setSelectedId('local-health'); setSource('templates'); }, [sessionToken, activeWorkspaceId]);
  const canEdit = ['OWNER', 'ADMIN', 'EDITOR'].includes(userRole || '');
  const catalogQuery = useQuery({ queryKey: ['catalog', sessionToken], queryFn: postpeckerApi.listCatalog, enabled: open && Boolean(sessionToken) });
  const previewQuery = useQuery({ queryKey: ['catalog-preview', sessionToken, selectedId], queryFn: () => postpeckerApi.previewCatalog(selectedId), enabled: open && source === 'published' && Boolean(selectedId && sessionToken) });
  const template = source === 'templates' ? API_TEMPLATES.find(item => item.id === selectedId) : undefined;
  const published = source === 'published' ? catalogQuery.data?.items.find(item => item.collectionId === selectedId) : undefined;
  const entries = source === 'templates' ? API_TEMPLATES.map(item => ({ id: item.id, name: item.name, description: item.description, count: item.operations.length })) : (catalogQuery.data?.items ?? []).map(item => ({ id: item.collectionId, name: item.name, description: item.description, count: item.requestCount }));
  const filtered = entries.filter(item => `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase()));
  const importMutation = useMutation({
    mutationFn: async (input: { workspaceId: string; token: string | null; templateId?: string; collectionId?: string; baseUrl: string }) => {
      if (input.templateId) {
        const result = await postpeckerApi.commitImport({ workspaceId: input.workspaceId, format: 'openapi-3', content: buildTemplateContent(input.templateId, input.baseUrl) });
        if (!result.collectionId) throw new Error('The template did not create a collection.');
        return result.collectionId;
      }
      return (await postpeckerApi.forkCollection(input.collectionId!, input.workspaceId)).id;
    },
    onSuccess: (collectionId, input) => {
      if (useAppStore.getState().sessionToken !== input.token) return;
      void queryClient.invalidateQueries({ queryKey: ['workspace-tree', input.workspaceId] });
      if (useAppStore.getState().activeWorkspaceId === input.workspaceId) {
        useAppStore.getState().setSidebarTab('collections'); useAppStore.getState().openCollectionTab(collectionId); onClose();
      }
    },
    onError: err => setError(err instanceof Error ? err.message : 'Could not import this API.'),
  });
  const unpublishMutation = useMutation({ mutationFn: postpeckerApi.unpublishCatalog, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['catalog', sessionToken] }); setSelectedId(''); }, onError: err => setError(err instanceof Error ? err.message : 'Could not unpublish this API.') });
  if (!open) return null;
  return <div role="dialog" aria-modal="true" aria-label="API Catalog" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
    <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] text-[var(--pp-text)]">
      <div className="flex items-center justify-between border-b border-[var(--pp-border)] p-4"><h2 className="m-0 flex items-center gap-2 text-base font-semibold"><Globe size={18} /> API Catalog</h2><button type="button" aria-label="Close catalog" onClick={onClose} className="rounded p-2 text-[var(--pp-text-muted)]"><X size={18} /></button></div>
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--pp-border)] p-3 text-sm"><Button size="sm" variant={source === 'templates' ? 'primary' : 'ghost'} onClick={() => { setSource('templates'); setSelectedId('local-health'); setError(''); }}>Starter templates</Button><Button size="sm" variant={source === 'published' ? 'primary' : 'ghost'} onClick={() => { setSource('published'); setSelectedId(''); setError(''); }}>Published by your team</Button><input aria-label="Search catalog" className="w-full min-w-0 basis-full sm:w-auto sm:basis-auto sm:flex-1 rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2" placeholder="Search APIs and templates" value={search} onChange={event => { setSearch(event.target.value); setSelectedId(''); }} /><Button size="sm" variant="ghost" onClick={() => void catalogQuery.refetch()} disabled={catalogQuery.isFetching}><RefreshCw size={14} /> Refresh</Button></div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-[minmax(220px,1fr)_2fr] md:overflow-hidden">
        <label className="grid shrink-0 gap-2 border-b border-[var(--pp-border)] p-3 text-sm md:hidden"><span>{source === 'templates' ? 'Choose a template' : 'Choose a published API'}</span><select aria-label="Choose catalog item" value={selectedId} onChange={event => { setSelectedId(event.target.value); setError(''); }} className="w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2"><option value="">{source === 'published' && catalogQuery.isPending ? 'Loading APIs…' : !filtered.length ? 'No matching APIs' : 'Select an API'}</option>{filtered.map(item => <option key={item.id} value={item.id}>{item.name} · {item.count} requests</option>)}</select>{source === 'published' && catalogQuery.isError ? <span role="alert" className="text-[var(--pp-danger)]">{catalogQuery.error.message}</span> : null}</label>
        <div className="hidden space-y-1 overflow-y-auto border-r border-[var(--pp-border)] p-3 md:block">
          {source === 'published' && catalogQuery.isPending ? <StatusState kind="loading" title="Loading published APIs…" /> : source === 'published' && catalogQuery.isError ? <StatusState kind="error" title="Could not load published APIs" description={catalogQuery.error.message} /> : !filtered.length ? <StatusState kind="empty" title={search ? 'No matching APIs' : 'No published APIs yet'} description={search ? 'Try another search.' : 'Publish a collection from its settings to make it available here.'} /> : filtered.map(item => <button type="button" key={item.id} onClick={() => { setSelectedId(item.id); setError(''); }} className={`w-full rounded-lg p-3 text-left ${selectedId === item.id ? 'bg-[var(--sk-selected)]' : 'hover:bg-[var(--pp-surface-elevated)]'}`}><span className="block text-sm font-semibold">{item.name}</span><span className="mt-1 block text-xs leading-relaxed text-[var(--pp-text-muted)]">{item.description}</span><span className="mt-2 block text-xs text-[var(--pp-text-muted)]">{item.count} requests</span></button>)}
        </div>
        <div className="min-w-0 shrink-0 space-y-4 p-4 md:overflow-y-auto">
          {!template && !published ? <StatusState kind="empty" title="Choose an API to preview" description="Review the requests and setup before creating a copy in your workspace." /> : <>
            <div><h3 className="m-0 text-lg font-semibold">{template?.name ?? published?.name}</h3><p className="mt-2 text-sm leading-relaxed text-[var(--pp-text-muted)]">{template?.description ?? published?.description}</p></div>
            {template ? <><label className="block space-y-1 text-sm"><span>API base URL</span><input aria-label="Template base URL" type="url" value={baseUrl} onChange={event => setBaseUrl(event.target.value)} className="w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-xs" /></label><p className="text-xs leading-relaxed text-[var(--pp-text-muted)]">Creates an editable collection with a baseUrl variable. Use Local Agent for APIs on your computer. {template.authenticated ? 'Set the bearerAuth_token variable in your environment before sending; no token is included.' : 'No credentials are included.'} Paths and example bodies are starting points; adapt them to your API.</p><div className="divide-y divide-[var(--pp-border)]">{template.operations.map(operation => <div key={`${operation.method}-${operation.path}`} className="flex flex-wrap items-center gap-3 py-3 text-sm"><Badge tone="info">{operation.method}</Badge><code className="break-all text-xs">{operation.path}</code><span className="text-[var(--pp-text-muted)]">{operation.name}</span></div>)}</div></> : previewQuery.isPending ? <StatusState kind="loading" title="Loading API preview…" /> : previewQuery.isError ? <StatusState kind="error" title="Could not preview this API" description={previewQuery.error.message} /> : <><p className="text-xs text-[var(--pp-text-muted)]">Published by {published?.publishedBy}. Import creates an independent copy, including its saved authentication and variables. Preview values are hidden.</p><div className="divide-y divide-[var(--pp-border)]">{previewQuery.data?.requests.map((request, index) => <div key={index} className="flex flex-wrap items-center gap-3 py-3 text-sm"><Badge tone="info">{request.method}</Badge><span>{request.name}</span><span className="text-xs text-[var(--pp-text-muted)]">{request.bodyMode} body · {request.authType} auth</span></div>)}</div>{previewQuery.data?.variables.length ? <div className="space-y-2 text-sm"><h4 className="m-0 font-medium">Variables to review</h4>{previewQuery.data.variables.map(variable => <div key={variable.key} className="flex flex-wrap gap-2"><code>{variable.key}</code><span className="text-[var(--pp-text-muted)]">{variable.isSecret ? 'Secret value hidden' : 'Value hidden'}</span></div>)}</div> : null}</>}
            {error ? <p role="alert" className="text-sm text-[var(--pp-danger)]">{error}</p> : null}
            {!canEdit ? <p className="text-xs text-[var(--pp-text-muted)]">An Editor role or higher is required to import collections.</p> : null}
            <div className="flex flex-wrap gap-2 border-t border-[var(--pp-border)] pt-4"><Button size="sm" variant="primary" disabled={!canEdit || !activeWorkspaceId || importMutation.isPending || source === 'published' && !previewQuery.data} onClick={() => { setError(''); importMutation.mutate({ workspaceId: activeWorkspaceId, token: sessionToken, templateId: template?.id, collectionId: published?.collectionId, baseUrl }); }}>{importMutation.isPending ? 'Importing…' : template ? 'Use template in workspace' : 'Import copy to workspace'}</Button>{published && canEdit ? <Button size="sm" variant="ghost" disabled={unpublishMutation.isPending} onClick={() => unpublishMutation.mutate(published.collectionId)}>Unpublish</Button> : null}</div>
          </>}
        </div>
      </div>
    </div>
  </div>;
}
