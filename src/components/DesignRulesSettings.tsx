import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { Button } from '../ui/index.js';
type Rules = { summarySeverity: 'off' | 'warning' | 'error'; operationIdSeverity: 'off' | 'warning' | 'error'; requireAuthentication: boolean; requireTags: boolean; requireHttps: boolean; requiredResponses: string[] };
export function DesignRulesSettings({ workspaceId, onSaved }: { workspaceId: string; onSaved: () => void }) {
  const token = useAppStore(state => state.sessionToken), role = useAppStore(state => state.userRole);
  const query = useQuery({ queryKey: ['design-rules', token, workspaceId], queryFn: () => postpeckerApi.getDesignRules(workspaceId) });
  const [rules, setRules] = useState<Rules | null>(null), [responses, setResponses] = useState('');
  useEffect(() => { if (query.data) { setRules(query.data.rules); setResponses(query.data.rules.requiredResponses.join(', ')); } }, [query.data]);
  const editable = ['OWNER', 'ADMIN'].includes(role || '');
  const save = useMutation({ mutationFn: () => postpeckerApi.saveDesignRules(workspaceId, { ...rules!, requiredResponses: responses.split(',').map(value => value.trim()).filter(Boolean) }), onSuccess: () => { void query.refetch(); onSaved(); } });
  const download = () => { if (!rules) return; const url = URL.createObjectURL(new Blob([JSON.stringify({ ...rules, requiredResponses: responses.split(',').map(value => value.trim()).filter(Boolean) }, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = 'design-rules.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return <details className="border-b border-[var(--pp-border)] p-3 text-xs"><summary className="cursor-pointer font-medium">Workspace design rules</summary>{query.isError ? <p role="alert" className="py-2 text-[var(--pp-danger)]">{query.error.message}</p> : rules ? <form className="mt-3 space-y-3" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <fieldset disabled={!editable || save.isPending} className="flex flex-wrap items-end gap-3">
      {(['summarySeverity', 'operationIdSeverity'] as const).map(key => <label key={key} className="space-y-1"><span className="block">{key === 'summarySeverity' ? 'Operation summaries' : 'Operation IDs'}</span><select aria-label={key === 'summarySeverity' ? 'Summary rule severity' : 'Operation ID rule severity'} value={rules[key]} onChange={event => setRules(current => ({ ...current!, [key]: event.target.value }))} className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">{['off', 'warning', 'error'].map(value => <option key={value}>{value}</option>)}</select></label>)}
      {([['requireAuthentication', 'Require authentication'], ['requireTags', 'Require API tags'], ['requireHttps', 'Require HTTPS release servers']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 py-2"><input type="checkbox" checked={rules[key]} onChange={event => setRules(current => ({ ...current!, [key]: event.target.checked }))} />{label}</label>)}
      <label className="space-y-1"><span className="block">Required response statuses</span><input aria-label="Required response statuses" placeholder="400, 401, 500" value={responses} onChange={event => setResponses(event.target.value)} className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2" /></label>
    </fieldset><p className="text-[var(--pp-text-muted)]">Apply the same rules in CI with <code>--rules design-rules.json</code>. These rules complement schema validation and change review.</p><div className="flex gap-2">{editable ? <Button type="submit" size="sm" disabled={save.isPending}>Save design rules</Button> : null}<Button size="sm" variant="ghost" onClick={download}>Download rules</Button></div>{save.isError ? <p role="alert" className="text-[var(--pp-danger)]">{save.error.message}</p> : save.isSuccess ? <p role="status" className="text-[var(--pp-success)]">Rules saved. Run change review again to apply them.</p> : null}
  </form> : <p role="status" className="mt-2">Loading design rules…</p>}</details>;
}
