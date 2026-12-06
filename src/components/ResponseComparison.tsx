import { useState } from 'react';
import { compareJson, ComparisonLimitError, MAX_COMPARISON_BODY_CHARS } from '../api/comparison.js';
import { computeLineDiff } from '../api/diff.js';
import type { RunResult } from '../contracts/index.js';

export interface ComparisonBaseline {
  id: string;
  label: string;
  body: string;
  status: number | null;
  totalMs?: number;
  truncated?: boolean;
}

export function ResponseComparison({ current, baselines }: { current: Pick<RunResult, 'bodyText' | 'statusCode'> & { timings: { totalMs: number }; truncated?: boolean }; baselines: ComparisonBaseline[] }) {
  const [baselineId, setBaselineId] = useState('');
  const [ignored, setIgnored] = useState('');
  const [mode, setMode] = useState<'json' | 'text'>('json');
  const baseline = baselines.find((item) => item.id === baselineId) ?? baselines[0];
  if (!baseline) return <p className="p-4 text-sm text-[var(--pp-text-muted)]">Save an example or send this request again to compare responses.</p>;
  let changes;
  let comparisonError = '';
  const oversized = baseline.body.length > MAX_COMPARISON_BODY_CHARS || (current.bodyText?.length ?? 0) > MAX_COMPARISON_BODY_CHARS;
  if (oversized) comparisonError = 'Response is too large to compare safely (250,000 characters maximum). Download the responses for offline comparison.';
  try {
    if (oversized) throw new ComparisonLimitError(comparisonError);
    changes = compareJson(JSON.parse(baseline.body), JSON.parse(current.bodyText ?? ''), ignored.split(',').map((p) => p.trim()).filter(Boolean));
  } catch (error) {
    if (error instanceof ComparisonLimitError) comparisonError = error.message;
    // Only malformed JSON falls back to a text comparison.
  }
  const delta = baseline.totalMs === undefined ? null : current.timings.totalMs - baseline.totalMs;
  const textLines = !oversized && (mode === 'text' || (!changes && !comparisonError)) ? computeLineDiff(baseline.body, current.bodyText ?? '') : [];
  return <section aria-label="Response comparison" className="space-y-3 text-xs">
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-1 space-y-1">Baseline
        <select aria-label="Comparison baseline" value={baseline.id} onChange={(e) => setBaselineId(e.target.value)} className="block w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
          {baselines.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="space-y-1">View
        <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="block rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2"><option value="json">JSON fields</option><option value="text">Text lines</option></select>
      </label>
    </div>
    <div className="flex flex-wrap gap-4 border-y border-[var(--pp-border)] py-2 font-mono">
      <span>Status: {baseline.status ?? '—'} → {current.statusCode ?? '—'}</span>
      {delta !== null && <span className={delta > 0 ? 'text-[var(--pp-warning)]' : 'text-[var(--pp-success)]'}>{Math.abs(delta).toFixed(0)} ms {delta > 0 ? 'slower' : delta < 0 ? 'faster' : 'difference'} ({baseline.totalMs?.toFixed(0)} → {current.timings.totalMs.toFixed(0)} ms)</span>}
      {changes && <span>{changes.length} field change{changes.length === 1 ? '' : 's'}</span>}
    </div>
    {(current.truncated || baseline.truncated) && <p role="status" className="text-[var(--pp-warning)]">A response was truncated. This comparison may be incomplete.</p>}
    {comparisonError && (mode === 'json' || oversized) ? <p role="alert" className="text-[var(--pp-warning)]">{comparisonError}</p> : mode === 'json' && changes ? <>
      <label className="block space-y-1 text-[var(--pp-text-muted)]">Ignore JSON Pointer paths (comma separated)
        <input value={ignored} onChange={(e) => setIgnored(e.target.value)} placeholder="/timestamp, /data/id" className="block w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[var(--pp-text)]" />
      </label>
      {changes.length === 0 ? <p role="status" className="py-3 text-[var(--pp-success)]">No JSON field changes after exclusions.</p> : <div className="overflow-x-auto"><table className="w-full text-left"><thead className="text-[var(--pp-text-muted)]"><tr><th className="p-2">Field / change</th><th className="p-2">Baseline</th><th className="p-2">Current</th></tr></thead><tbody>{changes.map((change) => <tr key={change.path} className="border-t border-[var(--pp-border)] align-top"><th scope="row" className="p-2 font-normal"><code>{change.path}</code><span className="mt-1 block text-[var(--pp-text-muted)]">{change.kind}</span></th><td className="max-w-72 break-all p-2 font-mono">{change.kind === 'added' ? '—' : JSON.stringify(change.before)}</td><td className="max-w-72 break-all p-2 font-mono">{change.kind === 'removed' ? '—' : JSON.stringify(change.after)}</td></tr>)}</tbody></table></div>}
    </> : <>
      {mode === 'json' && <p className="text-[var(--pp-text-muted)]">One response is not valid JSON. Showing text changes.</p>}
      {textLines.length > 500 && <p role="status">Showing the first 500 text lines. Download the responses to inspect all changes.</p>}
      <pre className="overflow-auto bg-[var(--sk-code-surface)] p-3">{textLines.slice(0, 500).map((line, index) => <div key={index} className={line.kind === 'add' ? 'text-[var(--pp-success)]' : line.kind === 'remove' ? 'text-[var(--pp-danger)]' : 'text-[var(--pp-text-muted)]'}>{line.kind === 'add' ? '+ ' : line.kind === 'remove' ? '- ' : '  '}{line.text}</div>)}</pre>
    </>}
  </section>;
}
