import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Button } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

export function ConflictModal() {
  const queryClient = useQueryClient();
  const { activeConflict, setActiveConflict, markTabSaved, activeWorkspaceId } = useAppStore();

  const overwriteMutation = useMutation({
    mutationFn: () => {
      if (!activeConflict) throw new Error('No conflict');
      return postpeckerApi.updateRequest(activeConflict.localDraft.id, {
        ...activeConflict.localDraft,
        expectedVersion: activeConflict.serverRevision,
      });
    },
    onSuccess: (saved) => {
      markTabSaved(saved);
      setActiveConflict(null);
      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
    },
  });

  const keepBothMutation = useMutation({
    mutationFn: () => {
      if (!activeConflict) throw new Error('No conflict');
      return postpeckerApi.createRequest({
        ...activeConflict.localDraft,
        id: undefined,
        name: `${activeConflict.localDraft.name} (Local Copy)`,
      });
    },
    onSuccess: () => {
      if (activeConflict) {
        markTabSaved(activeConflict.serverState);
      }
      setActiveConflict(null);
      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
    },
  });

  if (!activeConflict) return null;

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setActiveConflict(null); } }}
      aria-modal="true"
      aria-label="Resolve version conflict"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-4xl space-y-4 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge tone="warning">409 Conflict</Badge>
            <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">
              Concurrent Edit Detected on "{activeConflict.localDraft.name}"
            </h2>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setActiveConflict(null)}>
            Dismiss
          </Button>
        </div>

        <p className="m-0 text-xs text-[var(--pp-text-muted)]">
          Server revision is <strong>v{activeConflict.serverRevision}</strong>. Neither revision has been overwritten. Choose how to resolve:
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[var(--pp-text)]">Your Local Draft</span>
            <pre className="max-h-64 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text)]">
              {JSON.stringify(activeConflict.localDraft, null, 2)}
            </pre>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[var(--pp-text)]">
              Server Version (v{activeConflict.serverRevision})
            </span>
            <pre className="max-h-64 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text)]">
              {JSON.stringify(activeConflict.serverState, null, 2)}
            </pre>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              markTabSaved(activeConflict.serverState);
              setActiveConflict(null);
            }}
          >
            Keep Server (Discard Local)
          </Button>
          <Button
            variant="secondary"
            disabled={keepBothMutation.isPending}
            onClick={() => keepBothMutation.mutate()}
          >
            Keep Both (Save Local as Copy)
          </Button>
          <Button
            variant="danger"
            disabled={overwriteMutation.isPending}
            onClick={() => overwriteMutation.mutate()}
          >
            Overwrite Server with Local
          </Button>
        </div>
      </div>
    </div>
  );
}
