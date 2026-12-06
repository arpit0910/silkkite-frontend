import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { applyVisualTests, readVisualTests, visualTestName, type VisualAssertion } from '../api/visualTests.js';
import { safeUuid } from '../api/client.js';
import type { RunResult } from '../contracts/index.js';
import { Button } from '../ui/index.js';

export function VisualTestBuilder({ code, onApply, result }: { code: string; onApply: (code: string) => void; result?: RunResult }) {
  const [initial] = useState(() => {
    try { return { rows: readVisualTests(code), error: '' }; }
    catch { return { rows: [], error: 'Saved visual assertions could not be read. Your script has been preserved; review its metadata before applying changes.' }; }
  });
  const [rows, setRows] = useState(initial.rows);
  const [note, setNote] = useState('');
  const [error, setError] = useState(initial.error);
  const update = (id: string, patch: Partial<VisualAssertion>) => { setNote(''); setRows((prev) => prev.map((row) => row.id === id ? { ...row, ...patch } : row)); };
  const fieldClass = 'min-w-0 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-2 text-[var(--pp-text)]';
  return <section aria-label="Visual test builder" className="space-y-3 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Visual tests</h3><p className="mt-1 text-[var(--pp-text-muted)]">Build checks, apply to your script, then save and send. Existing script approval is preserved.</p></div><Button size="sm" variant="ghost" onClick={() => { setRows([...rows, { id: safeUuid(), kind: 'status', target: '', expected: '200', enabled: true }]); setNote(''); }}><Plus className="h-3.5 w-3.5" /> Add assertion</Button></div>
    {rows.length === 0 && <p className="py-3 text-[var(--pp-text-muted)]">Add your first check for a status code, response time, header, or JSON field.</p>}
    {rows.map((row, index) => {
      const assertion = result?.assertions.find((item) => item.name === visualTestName(row));
      return <div key={row.id} className="space-y-1 border-t border-[var(--pp-border)] pt-2"><div className="flex flex-wrap items-center gap-2">
        <input aria-label={`Enable assertion ${index + 1}`} type="checkbox" checked={row.enabled} onChange={(e) => update(row.id, { enabled: e.target.checked })} />
        <select aria-label={`Assertion ${index + 1} type`} className={fieldClass} value={row.kind} onChange={(e) => update(row.id, { kind: e.target.value as VisualAssertion['kind'], expected: e.target.value === 'status' ? '200' : e.target.value === 'latency' ? '500' : '', target: '' })}>
          <option value="status">Status code equals</option><option value="latency">Response time under (ms)</option><option value="header">Header contains</option><option value="jsonPath">JSON field equals</option><option value="exists">JSON field exists</option>
        </select>
        {['header', 'jsonPath', 'exists'].includes(row.kind) && <input aria-label={`Assertion ${index + 1} target`} className={`${fieldClass} flex-1`} placeholder={row.kind === 'header' ? 'content-type' : 'data.email or items[0].id'} value={row.target} onChange={(e) => update(row.id, { target: e.target.value })} />}
        {row.kind !== 'exists' && <input aria-label={`Assertion ${index + 1} expected value`} className={`${fieldClass} w-36 flex-1`} placeholder="Expected value" value={row.expected} onChange={(e) => update(row.id, { expected: e.target.value })} />}
        <button type="button" aria-label={`Remove assertion ${index + 1}`} className="rounded p-2 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]" onClick={() => { setRows(rows.filter((item) => item.id !== row.id)); setNote(''); }}><Trash2 className="h-4 w-4" /></button>
      </div><p className={assertion && row.enabled ? assertion.passed ? 'text-[var(--pp-success)]' : 'text-[var(--pp-danger)]' : 'text-[var(--pp-text-muted)]'}>{!row.enabled ? 'Disabled' : assertion ? `Last run: ${assertion.passed ? 'Passed' : `Failed — ${assertion.error ?? 'condition did not match'}`}` : 'No matching result in the last response'}</p></div>;
    })}
    <Button size="sm" variant="secondary" disabled={Boolean(initial.error)} onClick={() => {
      try { onApply(applyVisualTests(code, rows)); setError(''); setNote('Applied to post-response script. Save this request to keep your checks, then send to run them.'); }
      catch (err) { setError(err instanceof Error ? err.message : 'Could not build assertions.'); }
    }}>Apply to post-response script</Button>
    {error && <p role="alert" className="text-[var(--pp-danger)]">{error}</p>}{note && <p role="status" className="text-[var(--pp-success)]">{note}</p>}
  </section>;
}
