import { useState } from 'react';
import { ChevronDown, ChevronRight, Search, Terminal, Trash2, X } from 'lucide-react';
import { Badge, Button } from '../ui/index.js';
import { useAppStore } from '../store/useAppStore.js';

export function ConsoleDrawer() {
  const { consoleOpen, setConsoleOpen, consoleEntries, clearConsoleEntries } = useAppStore();
  const [filter, setFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!consoleOpen) return null;

  const q = filter.trim().toLowerCase();
  const visible = q
    ? consoleEntries.filter(
        (e) =>
          e.url.toLowerCase().includes(q) ||
          e.method.toLowerCase().includes(q) ||
          e.consoleOutput.some((l) => l.toLowerCase().includes(q)) ||
          (e.errorMessage ?? '').toLowerCase().includes(q),
      )
    : consoleEntries;

  return (
    <section
      aria-label="Request and Script Console"
      className="flex h-56 shrink-0 flex-col border-t border-[var(--pp-border)] bg-[var(--pp-surface)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-[var(--pp-accent)]" />
          <span className="font-semibold text-[var(--pp-text)]">Console</span>
          <Badge tone="neutral">{visible.length}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1.5 h-3 w-3 text-[var(--pp-text-muted)]" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter logs or URL..."
              className="h-6 w-48 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] pl-6 pr-2 text-[11px] text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] focus:border-[var(--pp-accent)] focus:outline-none"
            />
          </div>
          <Button size="sm" variant="ghost" onClick={clearConsoleEntries} title="Clear console">
            <Trash2 className="h-3 w-3" /> Clear
          </Button>
          <button
            type="button"
            aria-label="Close console"
            onClick={() => setConsoleOpen(false)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto font-mono text-[11px]">
        {visible.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[var(--pp-text-muted)]">
            No network or script logs yet. Send a request to inspect wire details and console.log() output.
          </div>
        ) : (
          visible.map((entry) => {
            const isOpen = expandedId === entry.id;
            const statusTone =
              entry.status === 'completed' && entry.statusCode && entry.statusCode < 400
                ? 'text-[var(--pp-success)]'
                : 'text-[var(--pp-danger)]';
            return (
              <div key={entry.id} className="border-b border-[var(--pp-border)]/60">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : entry.id)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[var(--pp-surface-2)]"
                >
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3 shrink-0 text-[var(--pp-text-muted)]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 shrink-0 text-[var(--pp-text-muted)]" />
                  )}
                  <span className="text-[10px] text-[var(--pp-text-muted)]">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                  <span className="font-semibold text-[var(--pp-accent)]">{entry.method}</span>
                  <span className="min-w-0 flex-1 truncate text-[var(--pp-text)]">{entry.url}</span>
                  <span className={`font-semibold ${statusTone}`}>
                    {entry.statusCode ?? entry.status.toUpperCase()}
                  </span>
                  <span className="text-[var(--pp-text-muted)]">{entry.totalMs.toFixed(1)} ms</span>
                  <span className="text-[10px] text-[var(--pp-text-muted)]">{entry.executionMode}</span>
                </button>
                {isOpen ? (
                  <div className="space-y-2 bg-[var(--pp-bg)] px-6 py-2 text-[11px]">
                    {entry.errorMessage ? (
                      <div className="rounded border border-[var(--pp-danger)]/30 bg-[var(--pp-danger-bg)] px-2 py-1 text-[var(--pp-danger)]">
                        Error: {entry.errorMessage}
                      </div>
                    ) : null}
                    {entry.consoleOutput.length > 0 ? (
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--pp-text-muted)]">
                          Script console.log
                        </div>
                        <div className="space-y-0.5 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                          {entry.consoleOutput.map((line, i) => (
                            <div key={i} className="text-[var(--pp-text)]">
                              {line}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--pp-text-muted)]">
                          Request Headers ({entry.requestHeaders.length})
                        </div>
                        <div className="max-h-28 overflow-y-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                          {entry.requestHeaders.length === 0 ? (
                            <span className="text-[var(--pp-text-muted)]">None</span>
                          ) : (
                            entry.requestHeaders.map((h, i) => (
                              <div key={i} className="truncate">
                                <span className="text-[var(--pp-text-muted)]">{h.key}:</span> {h.value}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--pp-text-muted)]">
                          Response Headers ({entry.responseHeaders.length})
                        </div>
                        <div className="max-h-28 overflow-y-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2">
                          {entry.responseHeaders.length === 0 ? (
                            <span className="text-[var(--pp-text-muted)]">None</span>
                          ) : (
                            entry.responseHeaders.map((h, i) => (
                              <div key={i} className="truncate">
                                <span className="text-[var(--pp-text-muted)]">{h.name}:</span> {h.value}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
