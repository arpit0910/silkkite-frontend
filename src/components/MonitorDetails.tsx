import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { Badge, Button, StatusState } from '../ui/index.js';

type Policy = { runnerId: string | null; runnerTokenRef: string | null; failureThreshold: number; cooldownMinutes: number; notifyRecovery: boolean; maintenanceUntil: string | null };
export function MonitorDetails({ id, workspaceId, name, onClose }: { id: string; workspaceId: string; name: string; onClose: () => void }) {
  const sessionToken = useAppStore(state => state.sessionToken), role = useAppStore(state => state.userRole);
  const editable = ['OWNER', 'ADMIN', 'EDITOR'].includes(role || '');
  const query = useQuery({ queryKey: ['monitor-history', sessionToken, workspaceId, id], queryFn: () => postpeckerApi.monitorHistory(id, workspaceId) });
  const runners = useQuery({ queryKey: ['monitor-runners', sessionToken, workspaceId], queryFn: () => postpeckerApi.listRunners(workspaceId) });
  const [policy, setPolicy] = useState<Policy>({ runnerId: null, runnerTokenRef: null, failureThreshold: 2, cooldownMinutes: 60, notifyRecovery: true, maintenanceUntil: null });
  const [note, setNote] = useState('');
  useEffect(() => { if (query.data) setPolicy(query.data.policy); }, [query.data]);
  const save = useMutation({ mutationFn: () => postpeckerApi.updateMonitorPolicy(id, workspaceId, policy), onSuccess: () => { setNote('Alert settings saved.'); void query.refetch(); } });
  const samples = query.data?.items ?? [];
  const durations = samples.map(sample => sample.totalMs).sort((a, b) => a - b);
  const p95 = durations.length ? Math.round(durations[Math.max(0, Math.ceil(durations.length * .95) - 1)]!) : null;
  const input = 'w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm';
  return createPortal(<div role="dialog" aria-modal="true" aria-label="Monitor alert settings" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
    <div className="max-h-[85dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl bg-[var(--pp-surface)] p-5 text-[var(--pp-text)] shadow-2xl">
      <div className="flex items-center justify-between gap-3"><h2 className="m-0 text-lg font-semibold">{name}</h2><Button size="sm" variant="ghost" onClick={onClose}>Close</Button></div>
      {query.isPending ? <StatusState kind="loading" title="Loading monitor history…" /> : query.isError ? <StatusState kind="error" title="Could not load monitor" description={query.error.message} /> : <>
        <p className="text-sm text-[var(--pp-text-muted)]">{samples.length} recent checks · {samples.length ? `${Math.round(samples.filter(sample => sample.status === 'completed').length / samples.length * 100)}% passed` : 'No checks yet'} · p95 collection duration {p95 === null ? '—' : `${p95} ms`}. History shows the latest 100 checks; up to 500 are retained.</p>
        <form className="space-y-3 border-y border-[var(--pp-border)] py-4" onSubmit={event => { event.preventDefault(); setNote(''); save.mutate(); }}>
          <h3 className="text-sm font-medium">Alert policy</h3>
          <fieldset disabled={!editable || save.isPending} className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm"><span>Execution location</span><select aria-label="Monitor execution location" value={policy.runnerId || ''} onChange={event => setPolicy(current => ({ ...current, runnerId: event.target.value || null }))} className={input}><option value="">This backend</option>{runners.data?.items.filter(runner => /^https?:/.test(runner.endpointUrl)).map(runner => <option key={runner.id} value={runner.id}>{runner.name} · {runner.status}</option>)}</select></label>
            {policy.runnerId ? <label className="space-y-1 text-sm"><span>Worker token reference (optional)</span><input aria-label="Monitor runner token reference" placeholder="vault://team/runnerToken" value={policy.runnerTokenRef || ''} onChange={event => setPolicy(current => ({ ...current, runnerTokenRef: event.target.value || null }))} className={input} /></label> : null}
            <label className="space-y-1 text-sm"><span>Consecutive failures before alert</span><input aria-label="Consecutive failures before alert" type="number" min={1} max={10} required value={policy.failureThreshold} onChange={event => setPolicy(current => ({ ...current, failureThreshold: Number(event.target.value) }))} className={input} /></label>
            <label className="space-y-1 text-sm"><span>Repeat-alert cooldown (minutes)</span><input aria-label="Alert cooldown minutes" type="number" min={0} max={10080} required value={policy.cooldownMinutes} onChange={event => setPolicy(current => ({ ...current, cooldownMinutes: Number(event.target.value) }))} className={input} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={policy.notifyRecovery} onChange={event => setPolicy(current => ({ ...current, notifyRecovery: event.target.checked }))} />Notify when recovered</label>
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="ghost" onClick={() => setPolicy(current => ({ ...current, maintenanceUntil: new Date(Date.now() + 3600000).toISOString() }))}>Mute alerts for 1 hour</Button><Button size="sm" variant="ghost" onClick={() => setPolicy(current => ({ ...current, maintenanceUntil: null }))}>Resume alerts</Button></div>
          </fieldset>
          {policy.runnerId ? <p className="text-xs text-[var(--pp-text-muted)]">Private runners need a healthy registered worker, matching collection/request IDs and credentials on that worker. An operator must allow its origin in REMOTE_RUNNER_ALLOWED_ORIGINS. Use a team secret restricted to the worker origin, or configure REMOTE_RUNNER_SERVICE_TOKEN on this backend.</p> : null}
          {runners.isError ? <p className="text-xs text-[var(--pp-danger)]">Could not load worker locations: {runners.error.message}</p> : null}
          <p className="text-xs text-[var(--pp-text-muted)]">{policy.maintenanceUntil && Date.parse(policy.maintenanceUntil) > Date.now() ? `Maintenance until ${new Date(policy.maintenanceUntil).toLocaleString()}. Checks continue while notifications are muted.` : 'Alerts are active. An alert webhook is configured when creating the monitor.'}</p>
          {save.isError ? <p role="alert" className="text-sm text-[var(--pp-danger)]">{save.error.message}</p> : null}{note ? <p role="status" className="text-sm text-[var(--pp-success)]">{note}</p> : null}
          {editable ? <Button type="submit" size="sm" disabled={save.isPending}>Save alert settings</Button> : null}
        </form>
        <div className="flex items-center justify-between"><h3 className="text-sm font-medium">Recent checks</h3><Button size="sm" variant="ghost" onClick={() => void query.refetch()}>Refresh</Button></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="text-[var(--pp-text-muted)]"><th className="py-2">Time</th><th>Status</th><th>Duration</th><th>Failed requests / assertions</th></tr></thead><tbody>{samples.map(sample => <tr key={sample.id} className="border-t border-[var(--pp-border)]"><td className="py-2">{new Date(sample.createdAt).toLocaleString()}</td><td><Badge tone={sample.status === 'completed' ? 'success' : 'danger'}>{sample.status}</Badge></td><td className="font-mono">{Math.round(sample.totalMs)} ms</td><td>{sample.failedRequests} / {sample.failedAssertions}</td></tr>)}</tbody></table></div>
      </>}
    </div>
  </div>, document.body);
}
