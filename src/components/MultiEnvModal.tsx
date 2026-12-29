import { useEffect, useRef, useState } from 'react';
import { GitCompare, Play, X } from 'lucide-react';
import type { Environment, RequestDefinition } from '../contracts/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { ResponseComparison } from './ResponseComparison.js';
import { Badge, Button } from '../ui/index.js';

interface MultiEnvModalProps {
  open: boolean;
  onClose: () => void;
  request: RequestDefinition;
  environments: Environment[];
}

export function MultiEnvModal({ open, onClose, request, environments }: MultiEnvModalProps) {
  const { activeWorkspaceId, sessionToken, globalVariablesByWorkspace } = useAppStore();
  const [selectedEnvIds, setSelectedEnvIds] = useState<string[]>([]);
  const [currentEnvId, setCurrentEnvId] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof postpeckerApi.runMultiEnv>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingRun = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const environmentIds = environments.map((env) => env.id).join('\0');
  useEffect(() => {
    generation.current++;
    pendingRun.current?.abort();
    pendingRun.current = null;
    setRunning(false);
    setSelectedEnvIds([]);
    setResult(null);
    setCurrentEnvId('');
    setError(null);
    return () => { generation.current++; pendingRun.current?.abort(); pendingRun.current = null; };
  }, [open, request, environmentIds, activeWorkspaceId, sessionToken]);

  if (!open) return null;

  const toggleEnv = (id: string) => {
    setSelectedEnvIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleRun = async () => {
    if (selectedEnvIds.length === 0 || pendingRun.current) return;
    const controller = new AbortController();
    pendingRun.current = controller;
    const runGeneration = generation.current;
    setRunning(true);
    setError(null);
    try {
      const res = await postpeckerApi.runMultiEnv({
        workspaceId: activeWorkspaceId,
        request,
        environmentIds: selectedEnvIds,
        globalVariables: globalVariablesByWorkspace[activeWorkspaceId] ?? [],
      }, controller.signal);
      if (runGeneration === generation.current && !controller.signal.aborted) setResult(res);
    } catch (err) {
      if (runGeneration === generation.current && !controller.signal.aborted) setError(err instanceof Error ? err.message : 'Multi-environment run failed');
    } finally {
      if (runGeneration === generation.current) { pendingRun.current = null; setRunning(false); }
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
            Choose environments explicitly. Requests run against each selected API and may modify its data:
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

        {error ? <div className="rounded bg-[var(--pp-danger-bg)] p-2 text-xs text-[var(--pp-danger)]">{error}</div> : null}

        {result ? (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
            <div className="flex items-center gap-2 text-xs">
              <Badge tone={result.consistentStatus ? 'success' : 'warning'}>
                {result.consistentStatus ? 'Consistent Status Across Envs' : 'Status Drift Detected'}
              </Badge>
            </div>
            {result.results.length > 1 && (() => {
              const current = result.results.find((item) => item.environmentId === currentEnvId) ?? result.results[1]!;
              return <div className="space-y-3 border-y border-[var(--pp-border)] py-3 text-[var(--pp-text)]">
                <label className="block text-xs">Current environment
                  <select aria-label="Current comparison environment" value={current.environmentId} onChange={(e) => setCurrentEnvId(e.target.value)} className="ml-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">{result.results.map((item) => <option key={item.environmentId} value={item.environmentId}>{item.environmentName}</option>)}</select>
                </label>
                <ResponseComparison current={{ bodyText: current.bodyText, truncated: current.truncated, statusCode: current.statusCode, timings: { totalMs: current.totalMs } }} baselines={result.results.filter((item) => item.environmentId !== current.environmentId).map((item) => ({ id: item.environmentId, label: item.environmentName, body: item.bodyText ?? '', status: item.statusCode, totalMs: item.totalMs, truncated: item.truncated }))} />
              </div>;
            })()}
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
                    <div className="text-[var(--pp-danger)]">{r.error}</div>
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
