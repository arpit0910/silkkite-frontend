import { useState } from 'react';
import { Button } from '../ui/index.js';
import { buildRegressionScript } from '../api/regression.js';
import { useAppStore } from '../store/useAppStore.js';

export function RegressionTestBuilder({ observedStatus }: { observedStatus: number | null }) {
  const [name, setName] = useState('Regression: expected API behaviour');
  const [status, setStatus] = useState(String(observedStatus && observedStatus < 400 ? observedStatus : 200));
  const [path, setPath] = useState('');
  const [expected, setExpected] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const inputClass = 'mt-1 block w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-sm placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100';
  let script = '';
  try { script = buildRegressionScript({ name, status: Number(status), path, expected }); } catch { /* Validation is shown on Add. */ }
  return <section className="mb-5 space-y-3 border-b border-[var(--pp-border)] pb-5" aria-label="Create regression test">
    <h3 className="text-sm font-semibold">Turn this response into a regression test</h3>
    <p className="text-[var(--pp-text-muted)]">Observed: {observedStatus ?? 'no HTTP response'}. Choose the result the API should return after the fix. Response contents are not copied automatically.</p>
    <div className="grid gap-3 sm:grid-cols-[1fr_130px]"><label>Test name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label><label>Expected status<input type="number" min={100} max={599} className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)} /></label></div>
    <div className="grid gap-3 sm:grid-cols-2"><label>JSON field path (optional)<input className={inputClass} placeholder="data.status" value={path} onChange={(e) => setPath(e.target.value)} /></label><label>Expected field value<input className={inputClass} placeholder='confirmed, true, 42 or JSON' value={expected} onChange={(e) => setExpected(e.target.value)} disabled={!path.trim()} /></label></div>
    {script && <details><summary className="cursor-pointer py-2">Preview assertion script</summary><pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words bg-[var(--pp-bg)] p-3">{script}</pre></details>}
    <Button size="sm" onClick={() => { try {
      const generated = buildRegressionScript({ name, status: Number(status), path, expected });
      const store = useAppStore.getState();
      const active = store.openTabs.find((tab) => tab.id === store.activeTabId);
      if (!active) throw new Error('Open a request before adding a test.');
      if (active.draft.scripts.postResponse.code.includes(generated)) { setNote('This test is already in the request.'); return; }
      store.updateActiveDraft((draft) => ({ ...draft, scripts: { ...draft.scripts, postResponse: { ...draft.scripts.postResponse, code: [draft.scripts.postResponse.code.trimEnd(), generated].filter(Boolean).join('\n\n') } } }));
      setError(''); setNote('Added to the request draft. Review the post-response script, approve it if needed, then save and run the request.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not add test'); } }}>Add regression to request</Button>
    {error && <p role="alert" className="text-rose-600 dark:text-rose-400">{error}</p>}{note && <p role="status" className="text-[var(--pp-text-muted)]">{note}</p>}
  </section>;
}
