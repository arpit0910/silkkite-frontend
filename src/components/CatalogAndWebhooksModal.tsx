import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Globe, RefreshCw, Trash2, Webhook, X } from 'lucide-react';
import { Badge, Button, StatusState } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { uiAlert } from './DialogModal.js';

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
            <Trash2 className="h-3 w-3 text-rose-400" /> Clear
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
        {replayNote ? <div className="rounded bg-emerald-500/15 p-2 text-xs text-emerald-600 dark:text-emerald-400">{replayNote}</div> : null}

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
  const { activeWorkspaceId } = useAppStore();
  const catalogQuery = useQuery({
    queryKey: ['catalog'],
    queryFn: postpeckerApi.listCatalog,
    enabled: open,
  });

  const forkMutation = useMutation({
    mutationFn: (collectionId: string) => postpeckerApi.forkCollection(collectionId, activeWorkspaceId),
    onSuccess: (forked) => {
      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
      void uiAlert(`Imported "${forked.name}" into your active workspace.`, 'Catalog Import Complete');
      onClose();
    },
    onError: (err) => {
      void uiAlert(err instanceof Error ? err.message : 'Failed to import from catalog', 'Catalog Error');
    },
  });

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Private API Network Catalog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col space-y-4 overflow-y-auto rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--pp-accent)]" />
            <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">Private API Network Catalog</h2>
          </div>
          <button
            type="button"
            aria-label="Close catalog"
            onClick={onClose}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          {(catalogQuery.data?.items ?? []).length === 0 ? (
            <StatusState
              kind="empty"
              title="No APIs published yet"
              description="Open any collection's Settings -> General and click Publish to Catalog to share it across your organisation."
            />
          ) : (
            catalogQuery.data?.items.map((item) => (
              <div
                key={item.collectionId}
                className="flex items-center justify-between gap-3 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-[var(--pp-text)]">{item.name}</div>
                  <div className="truncate text-[11px] text-[var(--pp-text-muted)]">
                    {item.description || 'No description'} · {item.requestCount} requests · by {item.publishedBy}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={forkMutation.isPending}
                  onClick={() => forkMutation.mutate(item.collectionId)}
                >
                  Import to Workspace
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
