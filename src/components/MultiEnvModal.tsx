import { useEffect, useState } from 'react';
import { GitCompare, Play, X } from 'lucide-react';
import type { Environment, RequestDefinition } from '../contracts/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { Badge, Button } from '../ui/index.js';

interface MultiEnvModalProps {
  open: boolean;
  onClose: () => void;
  request: RequestDefinition;
  environments: Environment[];
}

export function MultiEnvModal({ open, onClose, request, environments }: MultiEnvModalProps) {
  const { activeWorkspaceId, globalVariablesByWorkspace } = useAppStore();
  const [selectedEnvIds, setSelectedEnvIds] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof postpeckerApi.runMultiEnv>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedEnvIds(environments.slice(0, 3).map((e) => e.id));
    setResult(null);
    setError(null);
  }, [open, environments]);

  if (!open) return null;

  const toggleEnv = (id: string) => {
    setSelectedEnvIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleRun = async () => {
    if (selectedEnvIds.length === 0) return;
    setRunning(true);
    setError(null);
    try {
      const res = await postpeckerApi.runMultiEnv({
        workspaceId: activeWorkspaceId,
        request,
        environmentIds: selectedEnvIds,
        globalVariables: globalVariablesByWorkspace[activeWorkspaceId] ?? [],
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Multi-environment run failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare Across Multiple Environments"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] pb-3">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-[var(--pp-accent)]" />
            <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">
              Multi-Environment Side-by-Side Runner — {request.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multi-environment runner"
            className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="font-medium text-[var(--pp-text-muted)]">
            Select environments to compare (optional — normal Send remains single-environment):
          </div>
          <div className="flex flex-wrap gap-2">
            {environments.map((env) => (
              <label
                key={env.id}
                className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 ${
                  selectedEnvIds.includes(env.id)
                    ? 'border-[var(--pp-accent)] bg-[var(--pp-accent)]/10 text-[var(--pp-text)]'
                    : 'border-[var(--pp-border)] text-[var(--pp-text-muted)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedEnvIds.includes(env.id)}
                  onChange={() => toggleEnv(env.id)}
                />
                <span>{env.name}</span>
              </label>
            ))}
            {environments.length === 0 ? (
              <span className="text-[var(--pp-text-muted)]">No environments created yet.</span>
            ) : null}
          </div>
        </div>

        {error ? <div className="rounded bg-rose-500/15 p-2 text-xs text-rose-500">{error}</div> : null}

        {result ? (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
            <div className="flex items-center gap-2 text-xs">
              <Badge tone={result.consistentStatus ? 'success' : 'warning'}>
                {result.consistentStatus ? 'Consistent Status Across Envs' : 'Status Drift Detected'}
              </Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {result.results.map((r) => (
                <div
                  key={r.environmentId}
                  className="flex flex-col rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--pp-text)]">{r.environmentName}</span>
                    <Badge tone={r.statusCode && r.statusCode < 400 ? 'success' : 'danger'}>
                      {r.statusCode ?? r.status}
                    </Badge>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--pp-text-muted)]">
                    {r.totalMs} ms · {r.byteCount} B
                  </div>
                  {r.error ? (
                    <div className="text-rose-500">{r.error}</div>
                  ) : (
                    <pre className="max-h-48 flex-1 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[11px] text-[var(--pp-text)]">
                      {r.bodyText ?? '(empty)'}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--pp-border)] pt-3">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={running || selectedEnvIds.length === 0}
            onClick={() => void handleRun()}
          >
            <Play className="h-3.5 w-3.5" /> {running ? 'Running…' : `Run on ${selectedEnvIds.length} Env(s)`}
          </Button>
        </div>
      </div>
    </div>
  );
}
