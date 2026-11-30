import { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileBarChart2, X, XCircle } from 'lucide-react';
import { Badge, Button, methodTone } from '../ui/index.js';

export interface FinalReportItem {
  index: number;
  iteration?: number;
  method: string;
  name: string;
  url?: string;
  statusCode: number | null;
  durationMs: number;
  passed: boolean;
  assertions?: Array<{ name: string; passed: boolean; error?: string }>;
  detail?: string;
  error?: string | null;
}

interface RunReportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  startedAt?: string;
  finishedAt?: string;
  items: FinalReportItem[];
  onDownloadHtml?: () => void;
  onDownloadJunit?: () => void;
}

export function RunReportModal({
  open,
  onClose,
  title,
  startedAt,
  finishedAt,
  items,
  onDownloadHtml,
  onDownloadJunit,
}: RunReportModalProps) {
  const [filter, setFilter] = useState<'all' | 'passed' | 'failed'>('all');
  const [search, setSearch] = useState('');

  const stats = useMemo(() => {
    const total = items.length;
    const passed = items.filter((i) => i.passed).length;
    const failed = total - passed;
    const passRate = total > 0 ? Math.round((passed / total) * 100) : 100;
    const totalMs = items.reduce((acc, i) => acc + i.durationMs, 0);
    const avgMs = total > 0 ? Math.round(totalMs / total) : 0;
    return { total, passed, failed, passRate, totalMs, avgMs };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'passed' && !item.passed) return false;
      if (filter === 'failed' && item.passed) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.method.toLowerCase().includes(q) ||
        (item.url ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, filter, search]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Final API Test Report"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pp-border)] pb-3">
          <div className="flex items-center gap-2">
            <FileBarChart2 className="h-4 w-4 text-[var(--pp-accent)]" />
            <div>
              <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">Final Test Run Report — {title}</h2>
              {startedAt ? (
                <div className="text-[11px] text-[var(--pp-text-muted)]">
                  Started: {new Date(startedAt).toLocaleString()}
                  {finishedAt ? ` · Finished: ${new Date(finishedAt).toLocaleString()}` : ''}
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onDownloadHtml ? (
              <Button size="sm" variant="secondary" onClick={onDownloadHtml}>
                <Download className="h-3 w-3" /> HTML
              </Button>
            ) : null}
            {onDownloadJunit ? (
              <Button size="sm" variant="secondary" onClick={onDownloadJunit}>
                <Download className="h-3 w-3" /> JUnit XML
              </Button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close test report"
              className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 gap-2.5 text-xs md:grid-cols-5">
          <div className="rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="text-[10px] uppercase text-[var(--pp-text-muted)]">APIs Run</div>
            <div className="mt-0.5 text-lg font-bold text-[var(--pp-text)]">{stats.total}</div>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
            <div className="text-[10px] uppercase text-emerald-700 dark:text-emerald-300">Passed</div>
            <div className="mt-0.5 text-lg font-bold text-emerald-700 dark:text-emerald-300">{stats.passed}</div>
          </div>
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
            <div className="text-[10px] uppercase text-rose-700 dark:text-rose-300">Failed</div>
            <div className="mt-0.5 text-lg font-bold text-rose-700 dark:text-rose-300">{stats.failed}</div>
          </div>
          <div className="rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="text-[10px] uppercase text-[var(--pp-text-muted)]">Pass Rate</div>
            <div className="mt-0.5 text-lg font-bold text-[var(--pp-text)]">{stats.passRate}%</div>
          </div>
          <div className="rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="text-[10px] uppercase text-[var(--pp-text-muted)]">Total / Avg Time</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[var(--pp-text)]">
              {stats.totalMs} ms / {stats.avgMs} ms
            </div>
          </div>
        </div>

        {/* Filter & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            {(['all', 'passed', 'failed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-md px-2.5 py-1 capitalize ${
                  filter === f
                    ? 'bg-[var(--pp-accent)] font-semibold text-white'
                    : 'border border-[var(--pp-border)] text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
                }`}
              >
                {f} ({f === 'all' ? stats.total : f === 'passed' ? stats.passed : stats.failed})
              </button>
            ))}
          </div>
          <input
            type="search"
            placeholder="Filter APIs by name, method, or URL…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64 rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1 text-xs text-[var(--pp-text)]"
          />
        </div>

        {/* Results Table */}
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] text-[10px] uppercase text-[var(--pp-text-muted)]">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Method</th>
                <th className="px-3 py-2">API / Request</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Duration</th>
                <th className="px-3 py-2">Result</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={`${item.index}-${item.name}`} className="border-b border-[var(--pp-border)]/50 last:border-b-0">
                  <td className="px-3 py-2 font-mono text-[11px] text-[var(--pp-text-muted)]">
                    {item.iteration ? `#${item.iteration}.${item.index}` : `#${item.index}`}
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={methodTone(item.method)}>{item.method}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[var(--pp-text)]">{item.name}</div>
                    {item.url ? <div className="truncate max-w-md font-mono text-[10px] text-[var(--pp-text-muted)]">{item.url}</div> : null}
                    {item.detail ? <div className="font-mono text-[10px] text-sky-600 dark:text-sky-400">{item.detail}</div> : null}
                    {item.error ? <div className="text-[11px] text-rose-500">{item.error}</div> : null}
                    {item.assertions && item.assertions.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.assertions.map((a, aIdx) => (
                          <span
                            key={aIdx}
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              a.passed
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {a.passed ? '✓' : '✗'} {a.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 font-mono text-[var(--pp-text)]">{item.statusCode ?? 'ERR'}</td>
                  <td className="px-3 py-2 font-mono text-[var(--pp-text-muted)]">{item.durationMs} ms</td>
                  <td className="px-3 py-2">
                    {item.passed ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                        <XCircle className="h-3.5 w-3.5" /> FAIL
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-[var(--pp-text-muted)]">
                    No matching API runs.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end border-t border-[var(--pp-border)] pt-3">
          <Button size="sm" variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
