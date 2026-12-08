import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { Badge, Button } from '../ui/index.js';
export function NegativeTestPanel({ collectionId, workspaceId, requestId, environmentId }: { collectionId: string; workspaceId: string; requestId: string; environmentId?: string }) {
  const token = useAppStore(state => state.sessionToken);
  const specs = useQuery({ queryKey: ['security-specs', token, workspaceId], queryFn: () => postpeckerApi.listSpecs(workspaceId), enabled: Boolean(workspaceId) });
  const [specId, setSpecId] = useState(''), [authorized, setAuthorized] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [report, setReport] = useState<Awaited<ReturnType<typeof postpeckerApi.testNegativeValidation>> | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => { controller.current?.abort(); setReport(null); setAuthorized(false); setBusy(false); return () => controller.current?.abort(); }, [token, requestId, specId]);
  return <section className="space-y-3 border-t border-[var(--pp-border)] pt-4" aria-label="Schema negative checks">
    <h4 className="font-semibold">Schema negative checks</h4>
    <p className="text-xs text-[var(--pp-text-muted)]">Generate up to 10 invalid query/header cases from a matching saved OpenAPI operation. A successful GET baseline is required. Saved authentication is used; scripts, redirects, retries and cookie-jar changes are disabled. This checks input validation rather than proving API security.</p>
    <label className="block space-y-1"><span className="text-xs">Specification</span><select aria-label="Negative test specification" className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm" value={specId} disabled={busy} onChange={event => setSpecId(event.target.value)}><option value="">Choose a saved specification</option>{specs.data?.items.map(spec => <option key={spec.id} value={spec.id}>{spec.name}</option>)}</select></label>
    {specs.isError ? <p className="text-xs text-[var(--pp-danger)]">{specs.error.message}</p> : null}
    <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={authorized} disabled={busy} onChange={event => setAuthorized(event.target.checked)} />I am authorized to send a baseline and invalid-input GET requests to this API.</label>
    <div className="flex gap-2">{busy ? <Button size="sm" variant="danger" onClick={() => controller.current?.abort()}>Cancel negative checks</Button> : <Button size="sm" disabled={!authorized || !specId || !requestId} onClick={async () => { const pending = new AbortController(); controller.current = pending; setBusy(true); setError(''); setReport(null); try { const result = await postpeckerApi.testNegativeValidation(collectionId, { requestId, specId, environmentId, authorized: true }, pending.signal); if (!pending.signal.aborted) setReport(result); } catch (err) { if (!pending.signal.aborted) setError(err instanceof Error ? err.message : 'Could not run negative checks.'); } finally { if (controller.current === pending) { controller.current = null; setBusy(false); } } }}>Run negative checks</Button>}</div>
    {error ? <p role="alert" className="text-xs text-[var(--pp-danger)]">{error}</p> : null}{report ? <div role="status" className="space-y-2 text-xs"><p>{report.message}</p><p>Baseline: HTTP {report.baselineStatusCode ?? 'no response'} · {report.results.length}/{report.generatedCases} generated checks ran.</p>{report.results.map((result, index) => <div key={index} className="space-y-1 border-t border-[var(--pp-border)] pt-2"><p>{result.name} <Badge tone={result.outcome === 'passed' ? 'success' : result.outcome === 'failed' ? 'danger' : 'warning'}>{result.outcome}</Badge> HTTP {result.statusCode ?? '—'}</p><p>{result.message}</p></div>)}</div> : null}
  </section>;
}
