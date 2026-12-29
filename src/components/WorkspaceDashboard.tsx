import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FolderOpen, RefreshCw } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import type { Collection, RequestDefinition, RunResult } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
import { Button } from '../ui/index.js';

export function isFailedRun(run: RunResult): boolean {
  return run.status === 'failed' || (run.statusCode !== null && run.statusCode >= 400) || run.assertions.some((assertion) => !assertion.passed);
}

export function WorkspaceDashboard({ name, collections, requests, history, loading, error, onRefresh, onOpenCatalog }: {
  name: string; collections: Collection[]; requests: RequestDefinition[]; history: RunResult[];
  loading: boolean; error: Error | null; onRefresh: () => void; onOpenCatalog: () => void;
}) {
  const { activeWorkspaceId, sessionToken, openTabs, openRequestTab, setSidebarTab, setImportModalOpen } = useAppStore();
  const monitors = useQuery({ queryKey: ['monitors', activeWorkspaceId, sessionToken], queryFn: () => postpeckerApi.listMonitors(activeWorkspaceId), enabled: Boolean(activeWorkspaceId && sessionToken) });
  const recent = [...history].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const failed = recent.filter(isFailedRun);
  const drafts = openTabs.filter((tab) => tab.draft.workspaceId === activeWorkspaceId && tab.dirty);
  const openRun = (run: RunResult) => {
    const request = requests.find((item) => item.id === run.requestId);
    if (!request) return;
    openRequestTab(request);
    useAppStore.getState().setResponse(request.id, run);
  };
  return <section aria-label="Workspace overview" className="min-w-0 flex-1 overflow-y-auto bg-[var(--pp-bg)] text-[var(--pp-text)]">
    <div className="dashboard-content mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-semibold tracking-tight">{name}</h1><p className="mt-2 text-sm text-[var(--pp-text-muted)]">Pick up your work and see which APIs need attention.</p></div><div className="flex gap-2"><Button variant="ghost" size="sm" onClick={() => { onRefresh(); void monitors.refetch(); }}><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button><Button variant="primary" size="sm" onClick={() => setImportModalOpen(true)}>Import API</Button></div></header>
      {loading ? <p role="status" className="text-sm text-[var(--pp-text-muted)]">Loading workspace activity…</p> : error ? <div role="alert" className="text-sm text-[var(--pp-danger)]"><p>Could not load workspace activity: {error.message}</p><button type="button" className="mt-2 underline" onClick={onRefresh}>Try again</button></div> : <>
        {(!requests.length || !recent.some(run => !isFailedRun(run))) ? <section className="space-y-3 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5" aria-label="First API workflow">
          <h2 className="text-base font-semibold">Get your first successful request</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--pp-text-muted)]"><li>{requests.length ? 'A request is available. Open it and review the URL and variables.' : 'Import your collection or choose a free Catalog starter.'}</li><li>Choose Local Agent for localhost APIs, Browser Direct for APIs with browser access, or Backend Runner for server-accessible APIs.</li><li>Send one request and inspect its response before running a full collection.</li><li>Add a regression assertion, then connect the collection to CI and a monitor.</li></ol>
          <div className="flex flex-wrap gap-2"><Button size="sm" onClick={onOpenCatalog}>Browse free templates</Button><Button size="sm" variant="ghost" onClick={() => setImportModalOpen(true)}>Import existing collection</Button>{requests[0] ? <Button size="sm" variant="ghost" onClick={() => openRequestTab(requests[0]!)}>Open first request</Button> : null}</div>
        </section> : null}
        <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-[var(--pp-border)] py-4 text-sm">{[['Collections', collections.length], ['Requests', requests.length], ['Recent runs needing attention', failed.length], ['Unsaved drafts', drafts.length]].map(([label, value]) => <div key={label}><dt className="text-[var(--pp-text-muted)]">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}</dl>
        {drafts.length > 0 && <section><h2 className="text-base font-semibold">Continue editing</h2><div className="mt-3 flex flex-wrap gap-2">{drafts.map((tab) => <button type="button" key={tab.id} onClick={() => openRequestTab(tab.draft)} className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-3 py-2 text-sm hover:border-[var(--pp-accent)]">{tab.draft.name}<span className="ml-2 text-[var(--pp-warning)]">Unsaved</span></button>)}</div></section>}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
          <section className="min-w-0"><h2 className="text-base font-semibold">Recent requests</h2><p className="mt-1 text-xs text-[var(--pp-text-muted)]">Latest {Math.min(recent.length, 10)} of {recent.length} available runs. Select a request to inspect its response.</p>
            {recent.length === 0 ? <div className="mt-4 space-y-3 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5"><FolderOpen className="h-5 w-5 text-[var(--pp-accent)]" /><p className="text-sm">Your next successful request starts here.</p><p className="text-sm text-[var(--pp-text-muted)]">Import a collection or open a saved request, select an environment, and send it. Results will appear here.</p><Button size="sm" variant="secondary" onClick={() => setSidebarTab('collections')}>Browse collections <ArrowRight className="h-3.5 w-3.5" /></Button></div> : <ul className="mt-3 divide-y divide-[var(--pp-border)]">{recent.slice(0, 10).map((run) => {
              const request = requests.find((item) => item.id === run.requestId);
              return <li key={run.runId}><button type="button" disabled={!request} onClick={() => openRun(run)} className="flex w-full items-center justify-between gap-3 rounded px-1 py-3 text-left hover:bg-[var(--pp-surface)] disabled:cursor-default disabled:opacity-60"><div className="min-w-0"><p className="truncate text-sm font-medium">{request?.name ?? 'Deleted request'}</p><p className="mt-1 text-xs text-[var(--pp-text-muted)]">{new Date(run.startedAt).toLocaleString()} · {run.executionMode}</p></div><div className="shrink-0 text-right text-xs tabular-nums"><p className={isFailedRun(run) ? 'text-[var(--pp-danger)]' : 'text-[var(--pp-text-muted)]'}>{run.statusCode ?? run.status}{run.assertions.some((a) => !a.passed) ? ' · Test failed' : ''}</p><p className="mt-1 text-[var(--pp-text-muted)]">{run.timings.totalMs.toFixed(0)} ms</p></div></button></li>;
            })}</ul>}
          </section>
          <section><div className="flex items-center justify-between gap-2"><h2 className="text-base font-semibold">Monitor health</h2><button type="button" onClick={() => setSidebarTab('monitors')} className="text-xs text-[var(--pp-accent)] underline underline-offset-4">Manage</button></div>
            {monitors.isPending ? <p role="status" className="mt-3 text-sm text-[var(--pp-text-muted)]">Loading monitors…</p> : monitors.isError ? <p role="alert" className="mt-3 text-sm text-[var(--pp-danger)]">Could not load monitors. <button type="button" className="underline" onClick={() => void monitors.refetch()}>Retry</button></p> : monitors.data.items.length === 0 ? <p className="mt-3 text-sm text-[var(--pp-text-muted)]">No monitors yet. Add a website, API endpoint or collection check.</p> : <ul className="mt-3 divide-y divide-[var(--pp-border)]">{monitors.data.items.map((monitor) => <li key={monitor.id} className="py-3"><p className="text-sm font-medium">{monitor.name}</p><p className="mt-1 text-xs text-[var(--pp-text-muted)]">{!monitor.enabled ? 'Paused' : monitor.lastStatus ?? 'Awaiting first run'} · Every {monitor.intervalMinutes} min</p><p className="mt-1 text-xs text-[var(--pp-text-muted)]">{monitor.lastRunAt ? `Last run ${new Date(monitor.lastRunAt).toLocaleString()}` : 'No runs recorded'}</p></li>)}</ul>}
          </section>
        </div>
      </>}
    </div>
  </section>;
}
