import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Collection, Environment, RequestDefinition } from '../contracts/index.js';
import { Badge, Button } from '../ui/index.js';
import { Play, Square } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { RunReportModal } from './RunReportModal.js';
import { AccessControlPanel } from './AccessControlPanel.js';

interface RunnerModalProps {
  collections: Collection[];
  requests: RequestDefinition[];
  environments: Environment[];
}

export function RunnerModal({ collections, requests, environments }: RunnerModalProps) {
  const { runnerCollectionId, setRunnerCollectionId, activeEnvironmentId, activeWorkspaceId } = useAppStore();
  const [mode, setMode] = useState<'functional' | 'load' | 'security'>('functional');
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [setupRequestId, setSetupRequestId] = useState('');
  const [cleanupRequestId, setCleanupRequestId] = useState('');
  const [stopOnError, setStopOnError] = useState(false);
  const [openReportOnComplete, setOpenReportOnComplete] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [dataFormat, setDataFormat] = useState<'json' | 'csv'>('json');
  const [dataContent, setDataContent] = useState('');
  const [virtualUsers, setVirtualUsers] = useState(5);
  const [iterationsPerVu, setIterationsPerVu] = useState(5);
  const [loadProfile, setLoadProfile] = useState<'steady' | 'burst-spam' | 'spike' | 'ramp-up'>('steady');
  const [thinkTimeMs, setThinkTimeMs] = useState(0);
  const [maxRequests, setMaxRequests] = useState('');
  const [maxP95Ms, setMaxP95Ms] = useState('');
  const [minPassRate, setMinPassRate] = useState('');
  const [distributed, setDistributed] = useState(false);
  const [runners, setRunners] = useState<Array<{ id: string; name: string; region: string; maxVUs: number; status: string }>>([]);
  const [newRunnerName, setNewRunnerName] = useState('Worker US-East');
  const [newRunnerRegion, setNewRunnerRegion] = useState('us-east-1');
  const [newRunnerEndpoint, setNewRunnerEndpoint] = useState('local://worker');
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof postpeckerApi.runCollection>> | null>(null);
  const [loadSummary, setLoadSummary] = useState<Awaited<ReturnType<typeof postpeckerApi.runCollectionLoadTest>> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!runnerCollectionId || !activeWorkspaceId || mode !== 'load') return;
    void postpeckerApi.listRunners(activeWorkspaceId).then((res) => setRunners(res.items)).catch(err => setError(err instanceof Error ? err.message : 'Could not load workers. Reopen Load testing to retry.'));
  }, [runnerCollectionId, activeWorkspaceId, mode]);

  const registerWorker = useMutation({ mutationFn: async () => {
    setError(null);
    await postpeckerApi.registerRunner({ workspaceId: activeWorkspaceId, name: newRunnerName.trim() || 'Worker', region: newRunnerRegion.trim() || 'local', endpointUrl: newRunnerEndpoint.trim() || 'local://worker', maxVUs: 50 });
    setRunners((await postpeckerApi.listRunners(activeWorkspaceId)).items);
  }, onError: err => setError(err instanceof Error ? err.message : 'Could not register worker. Check the endpoint and try again.') });

  if (!runnerCollectionId) return null;

  const col = collections.find((c) => c.id === runnerCollectionId);
  const colRequests = requests
    .filter((r) => r.collectionId === runnerCollectionId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeIds = selectedIds ?? colRequests.map((r) => r.id);
  const activeEnv = environments.find((e) => e.id === activeEnvironmentId);

  const handleRun = async () => {
    if (mode === 'functional' && !activeIds.some((id) => id !== setupRequestId && id !== cleanupRequestId)) { setError('Select at least one test request besides setup and cleanup.'); return; }
    setError(null);
    setSummary(null);
    setLoadSummary(null);
    setIsRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      if (mode === 'load') {
        const res = await postpeckerApi.runCollectionLoadTest(
          runnerCollectionId,
          {
            virtualUsers,
            iterationsPerVu,
            profile: loadProfile,
            thinkTimeMs: loadProfile === 'burst-spam' ? 0 : thinkTimeMs,
            maxRequests: maxRequests.trim() ? Number(maxRequests) : undefined,
            environmentVariables: activeEnv?.variables ?? [],
            maxP95Ms: maxP95Ms.trim() ? Number(maxP95Ms) : undefined,
            minPassRate: minPassRate.trim() ? Number(minPassRate) : undefined,
            distributed,
            runnerIds: distributed ? runners.map((r) => r.id) : [],
          },
          controller.signal,
        );
        setLoadSummary(res);
      } else {
        const res = await postpeckerApi.runCollection(
          runnerCollectionId,
          {
            requestIds: activeIds.filter((id) => id !== setupRequestId && id !== cleanupRequestId),
            setupRequestId: setupRequestId || undefined,
            cleanupRequestId: cleanupRequestId || undefined,
            environmentVariables: activeEnv?.variables ?? [],
            iterationDataFormat: dataContent.trim() ? dataFormat : undefined,
            iterationDataContent: dataContent.trim() ? dataContent : undefined,
            stopOnError,
          },
          controller.signal,
        );
        setSummary(res);
        if (openReportOnComplete) setReportOpen(true);
      }
    } catch (err) {
      setError(controller.signal.aborted ? 'Collection run cancelled' : err instanceof Error ? err.message : 'Run failed');
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  };

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { abortRef.current?.abort(); setRunnerCollectionId(null); setSelectedIds(null); setSummary(null); setLoadSummary(null); setError(null); } }}
      aria-modal="true"
      aria-label="Collection Runner"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col space-y-4 overflow-y-auto rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">
            Collection Runner — {col?.name ?? runnerCollectionId}
          </h2>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              abortRef.current?.abort();
              setRunnerCollectionId(null);
              setSelectedIds(null);
              setSummary(null);
              setLoadSummary(null);
              setError(null);
            }}
          >
            Close
          </Button>
        </div>

        <div className="runner-tabs flex flex-wrap gap-2 border-b border-[var(--pp-border)] pb-2 text-xs">
          <button
            type="button"
            aria-pressed={mode === 'functional'} disabled={isRunning}
            onClick={() => setMode('functional')}
            className={`rounded px-2.5 py-1 font-medium ${
              mode === 'functional'
                ? 'bg-[var(--pp-accent)] text-[var(--pp-accent-contrast)]'
                : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
            }`}
          >
            Functional Run
          </button>
          <button
            type="button"
            aria-pressed={mode === 'load'} disabled={isRunning}
            onClick={() => setMode('load')}
            className={`rounded px-2.5 py-1 font-medium ${
              mode === 'load'
                ? 'bg-[var(--pp-accent)] text-[var(--pp-accent-contrast)]'
                : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
            }`}
          >
            Load Test
          </button>
          <button type="button" aria-pressed={mode === 'security'} disabled={isRunning} onClick={() => { setMode('security'); setSummary(null); setLoadSummary(null); setError(null); }}
            className={`rounded px-2.5 py-1 font-medium ${mode === 'security' ? 'bg-[var(--pp-accent)] text-[var(--pp-accent-contrast)]' : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'}`}>
            Security
          </button>
        </div>

        {mode === 'security' ? <AccessControlPanel key={runnerCollectionId} collectionId={runnerCollectionId} requests={colRequests} environmentId={activeEnv?.id} /> : mode === 'load' ? (
          <div className="space-y-3">
          <div className="grid gap-3 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs md:grid-cols-4">
            <label className="space-y-1">
              <span className="block font-semibold text-[var(--pp-text)]">
                Virtual Users ({distributed ? '1-500' : '1-50'})
              </span>
              <input
                type="number"
                min={1}
                max={distributed ? 500 : 50}
                value={virtualUsers}
                onChange={(e) => setVirtualUsers(Math.max(1, Math.min(distributed ? 500 : 50, Number(e.target.value) || 1)))}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-[var(--pp-text)]">Iterations / VU (1-100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={iterationsPerVu}
                onChange={(e) => setIterationsPerVu(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-[var(--pp-text)]">Max p95 SLA (ms)</span>
              <input
                type="number"
                min={1}
                placeholder="Optional"
                value={maxP95Ms}
                onChange={(e) => setMaxP95Ms(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-[var(--pp-text)]">Min Pass Rate (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="Optional"
                value={minPassRate}
                onChange={(e) => setMinPassRate(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-[var(--pp-text)]">Traffic Profile</span>
              <select
                value={loadProfile}
                onChange={(e) => setLoadProfile(e.target.value as 'steady' | 'burst-spam' | 'spike' | 'ramp-up')}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              >
                <option value="steady">Steady Load</option>
                <option value="burst-spam">Spam / Burst Flood (0ms delay)</option>
                <option value="spike">Traffic Spike</option>
                <option value="ramp-up">Gradual Ramp-Up</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-[var(--pp-text)]">Think Time (ms)</span>
              <input
                type="number"
                min={0}
                max={10000}
                disabled={loadProfile === 'burst-spam'}
                value={loadProfile === 'burst-spam' ? 0 : thinkTimeMs}
                onChange={(e) => setThinkTimeMs(Math.max(0, Math.min(10000, Number(e.target.value) || 0)))}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)] disabled:opacity-50"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="block font-semibold text-[var(--pp-text)]">Max Requests Cap (1-5000)</span>
              <input
                type="number"
                min={1}
                max={5000}
                placeholder="Optional (caps total spam/load requests)"
                value={maxRequests}
                onChange={(e) => setMaxRequests(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
            </label>
          </div>
          <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold text-[var(--pp-text)]">
                <input
                  type="checkbox"
                  checked={distributed}
                  onChange={(e) => setDistributed(e.target.checked)}
                />
                <span>Distributed Multi-Worker Mode (scale up to 500 VUs across runners)</span>
              </label>
              <span className="text-[11px] text-[var(--pp-text-muted)]">
                {runners.length} runner(s) registered
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Runner Name"
                value={newRunnerName}
                onChange={(e) => setNewRunnerName(e.target.value)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
              <input
                type="text"
                placeholder="Region (e.g. us-east-1)"
                value={newRunnerRegion}
                onChange={(e) => setNewRunnerRegion(e.target.value)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
              <label className="min-w-0 flex-1">Worker endpoint<input type="text" value={newRunnerEndpoint} onChange={event => setNewRunnerEndpoint(event.target.value)} placeholder="https://worker.example.com" className="mt-1 block w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]" /></label>
              <Button
                size="sm"
                variant="secondary"
                disabled={registerWorker.isPending}
                onClick={() => registerWorker.mutate()}
              >
                {registerWorker.isPending ? 'Registering…' : 'Register worker'}
              </Button>
            </div>
            <p className="text-[var(--pp-text-muted)]">local://worker runs another concurrent pool on this backend. Remote endpoints need a deployed SilkKite worker with access to the same collection data, an operator-approved origin, and a heartbeat every 30 seconds. Each worker supports up to 50 VUs. Runs fail if online capacity is insufficient.</p>
            {runners.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {runners.map((r) => (
                  <Badge key={r.id} tone="info">
                    {r.name} ({r.region} · {Math.min(50, r.maxVUs)} VUs · {r.status})
                  </Badge>
                ))}
              </div>
            )}
          </div>
          </div>
        ) : (
        <div className="grid gap-4 text-xs md:grid-cols-2">
          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="font-semibold text-[var(--pp-text)]">Run Order ({activeIds.length} selected)</div>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {colRequests.map((r) => {
                const checked = activeIds.includes(r.id);
                return (
                  <label key={r.id} className="flex items-center gap-2 text-[var(--pp-text)]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setSelectedIds(
                          e.target.checked ? [...activeIds, r.id] : activeIds.filter((id) => id !== r.id),
                        );
                      }}
                    />
                    <span className="font-mono text-[10px] text-[var(--pp-text-muted)]">{r.method}</span>
                    <span className="truncate">{r.name}</span>
                  </label>
                );
              })}
            </div>
            <label className="flex items-center gap-2 pt-1 text-[var(--pp-text-muted)]">
              <input
                type="checkbox"
                checked={stopOnError}
                onChange={(e) => setStopOnError(e.target.checked)}
              />
              Stop on first error / failed assertion
            </label>
            <label className="flex items-center gap-2 text-[var(--pp-text-muted)]">
              <input
                type="checkbox"
                checked={openReportOnComplete}
                onChange={(e) => setOpenReportOnComplete(e.target.checked)}
              />
              View final report of all APIs after run
            </label>
          </div>

          <section className="space-y-3 rounded border border-[var(--pp-border)] p-3" aria-label="Test data lifecycle"><h3 className="font-semibold">Test data setup and cleanup</h3><p className="text-[var(--pp-text-muted)]">Run a saved setup request before each iteration and cleanup afterward, including after test failures. Cancellation stops all requests. Use approved scripts to extract values into variables for the remaining steps.</p><div className="grid gap-3 sm:grid-cols-2">{[['Setup request', setupRequestId, setSetupRequestId], ['Cleanup request', cleanupRequestId, setCleanupRequestId]].map(([label, value, setter]) => <label key={String(label)}>{String(label)}<select value={String(value)} disabled={isRunning} onChange={(event) => (setter as (value: string) => void)(event.target.value)} className="mt-1 block w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2"><option value="">None</option>{colRequests.map((request) => <option key={request.id} value={request.id}>{request.method} {request.name}</option>)}</select></label>)}</div></section>
          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--pp-text)]">Iteration Data (optional)</span>
              <select
                value={dataFormat}
                onChange={(e) => setDataFormat(e.target.value as 'json' | 'csv')}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-0.5 text-[var(--pp-text)]"
              >
                <option value="json">JSON</option>
                <option value="csv">CSV</option>
              </select>
            </div>
            <textarea
              rows={5}
              placeholder={
                dataFormat === 'json'
                  ? '[{"userId":"1"},{"userId":"2"}]'
                  : 'userId,role\n1,admin\n2,tester'
              }
              value={dataContent}
              onChange={(e) => setDataContent(e.target.value)}
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
            />
          </div>
        </div>
        )}

        <div className="flex items-center justify-between">
          <div className="text-xs text-[var(--pp-text-muted)]">
            Environment: {activeEnv?.name ?? 'None'}
          </div>
          {mode === 'security' ? null : isRunning ? (
            <Button variant="danger" onClick={() => abortRef.current?.abort()}>
              <Square className="h-3.5 w-3.5" /> Cancel Run
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={mode === 'functional' ? activeIds.length === 0 : colRequests.length === 0}
              onClick={handleRun}
            >
              <Play className="h-3.5 w-3.5" /> {mode === 'load' ? 'Run Load Test' : 'Run Collection'}
            </Button>
          )}
        </div>

        {error ? (
          <div role="alert" className="rounded bg-[var(--pp-danger-bg)] p-2.5 text-xs text-[var(--pp-danger)]">
            {error}
          </div>
        ) : null}

        {loadSummary ? (
          <div className="space-y-3 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={loadSummary.slaPassed ? 'success' : 'danger'}>
                {loadSummary.slaPassed ? 'SLA PASSED' : 'SLA FAILED'}
              </Badge>
              {loadSummary.profile && (
                <Badge tone="info">{loadSummary.profile.toUpperCase()}</Badge>
              )}
              {(loadSummary.rateLimitedCount ?? 0) > 0 && (
                <Badge tone="warning">429 Rate Limited: {loadSummary.rateLimitedCount}</Badge>
              )}
              <span>VUs: {loadSummary.virtualUsers}</span>
              <span>RPS: {loadSummary.rps}</span>
              <span>Requests: {loadSummary.passedRequests}/{loadSummary.totalRequests} passed</span>
              <span>Duration: {loadSummary.durationMs} ms</span>
            </div>
            {loadSummary.statusBreakdown && Object.keys(loadSummary.statusBreakdown).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--pp-text-muted)]">HTTP Status Breakdown:</span>
                {Object.entries(loadSummary.statusBreakdown).map(([code, count]) => (
                  <Badge
                    key={code}
                    tone={code.startsWith('2') ? 'success' : code === '429' ? 'warning' : 'danger'}
                  >
                    {code}: {count}
                  </Badge>
                ))}
              </div>
            )}
            {loadSummary.latencyMs && (
              <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
                {(['min', 'avg', 'p50', 'p95', 'p99', 'max'] as const).map((k) => (
                  <div key={k} className="rounded border border-[var(--pp-border)]/60 bg-[var(--pp-surface)] p-2 text-center">
                    <div className="text-[10px] uppercase text-[var(--pp-text-muted)]">{k}</div>
                    <div className="font-mono font-semibold text-[var(--pp-text)]">
                      {loadSummary.latencyMs![k]} ms
                    </div>
                  </div>
                ))}
              </div>
            )}
            {loadSummary.nodeMetrics && loadSummary.nodeMetrics.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[var(--pp-text-muted)]">Per-Runner Node Metrics</div>
                {loadSummary.nodeMetrics.map((n) => (
                  <div key={n.runnerId} className="flex items-center justify-between rounded border border-[var(--pp-border)]/60 bg-[var(--pp-surface)] px-2.5 py-1">
                    <span>{n.runnerName} ({n.region}) · {n.virtualUsers} VUs</span>
                    <span className="font-mono">{n.passedRequests}/{n.totalRequests} pass · avg {n.avgMs}ms · p95 {n.p95Ms}ms</span>
                  </div>
                ))}
              </div>
            )}
            {(loadSummary.slaFailures?.length ?? 0) > 0 ? (
              <div className="space-y-1 rounded bg-[var(--pp-danger-bg)] p-2 text-[var(--pp-danger)]">
                {loadSummary.slaFailures!.map((f, i) => (
                  <div key={i}>{f}</div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {summary ? (
          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={summary.status === 'completed' ? 'success' : summary.status === 'cancelled' ? 'warning' : 'danger'}>
                  {summary.status.toUpperCase()}
                </Badge>
                <span>Iterations: {summary.totalIterations}</span>
                <span>Requests: {summary.passedRequests}/{summary.totalRequests} passed</span>
                <span>Assertions: {summary.passedAssertions}/{summary.totalAssertions} passed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="primary" onClick={() => setReportOpen(true)}>
                  View Final Report
                </Button>
                {(['html', 'junit'] as const).map((fmt) => (
                  <Button
                    key={fmt}
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const rep = await postpeckerApi.exportRunReport({
                        format: fmt,
                        suiteName: col?.name ?? 'SilkKite Collection',
                        summary,
                      });
                      const blob = new Blob([rep.content], { type: rep.mimeType });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = rep.filename;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Download {fmt.toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {summary.items.map((item, idx) => (
                <div
                  key={`${item.iteration}-${item.requestId}-${idx}`}
                  className="flex items-center justify-between rounded border border-[var(--pp-border)]/60 bg-[var(--pp-surface)] px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--pp-text-muted)]">#{item.iteration}</span>
                    <span className="font-mono text-[10px] font-bold">{item.method}</span>
                    <span className="font-medium text-[var(--pp-text)]">{item.requestName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--pp-text-muted)]">
                      {item.result.timings.totalMs.toFixed(0)} ms
                    </span>
                    <Badge tone={item.result.status === 'completed' && item.result.assertions.every((a) => a.passed) ? 'success' : 'danger'}>
                      {item.result.statusCode ?? item.result.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {summary ? (
        <RunReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          title={col?.name ?? 'Collection Run'}
          startedAt={summary.items[0]?.result.startedAt}
          finishedAt={summary.items[summary.items.length - 1]?.result.finishedAt}
          items={summary.items.map((item, idx) => ({
            index: idx + 1,
            iteration: item.iteration,
            method: item.method,
            name: item.requestName,
            statusCode: item.result.statusCode,
            durationMs: Math.round(item.result.timings.totalMs),
            passed: item.result.status === 'completed' && item.result.assertions.every((a) => a.passed),
            assertions: item.result.assertions,
            error: item.result.error?.message ?? null,
          }))}
          onDownloadHtml={async () => {
            const rep = await postpeckerApi.exportRunReport({
              format: 'html',
              suiteName: col?.name ?? 'SilkKite Collection',
              summary,
            });
            const blob = new Blob([rep.content], { type: rep.mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = rep.filename;
            a.click();
            URL.revokeObjectURL(url);
          }}
          onDownloadJunit={async () => {
            const rep = await postpeckerApi.exportRunReport({
              format: 'junit',
              suiteName: col?.name ?? 'SilkKite Collection',
              summary,
            });
            const blob = new Blob([rep.content], { type: rep.mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = rep.filename;
            a.click();
            URL.revokeObjectURL(url);
          }}
        />
      ) : null}
    </div>
  );
}
