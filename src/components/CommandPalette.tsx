import { useEffect, useState } from 'react';
import { Command, Search, X } from 'lucide-react';
import type { Collection, Environment, RequestDefinition } from '../contracts/index.js';
import { Badge, methodTone } from '../ui/index.js';
import { useAppStore } from '../store/useAppStore.js';

interface CommandPaletteProps {
  collections: Collection[];
  requests: RequestDefinition[];
  environments: Environment[];
  open: boolean;
  onClose: () => void;
  onOpenFlows?: () => void;
  onOpenWebhooks?: () => void;
  onOpenCatalog?: () => void;
}

export function CommandPalette({
  collections,
  requests,
  environments,
  open,
  onClose,
  onOpenFlows,
  onOpenWebhooks,
  onOpenCatalog,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const {
    openRequestTab,
    setActiveEnvironmentId,
    setEditingCollectionId,
    setImportModalOpen,
    setInfoPage,
  } = useAppStore();

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedReqs = requests
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.urlTemplate.toLowerCase().includes(q) || r.method.toLowerCase().includes(q))
    .slice(0, 8);
  const matchedCols = collections
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .slice(0, 5);
  const matchedEnvs = environments
    .filter((e) => !q || e.name.toLowerCase().includes(q))
    .slice(0, 5);

  const actions = [
    { label: 'Import API (Postman / OpenAPI / AsyncAPI / URL)', run: () => setImportModalOpen(true) },
    ...(onOpenFlows ? [{ label: 'Open Visual API Flows Builder', run: onOpenFlows }] : []),
    ...(onOpenWebhooks ? [{ label: 'Open Webhook Catcher Inspector', run: onOpenWebhooks }] : []),
    ...(onOpenCatalog ? [{ label: 'Open Private API Network Catalog', run: onOpenCatalog }] : []),
    {
      label: 'Open Features Documentation',
      run: () => {
        window.history.pushState(null, '', '/features');
        window.dispatchEvent(new PopStateEvent('popstate'));
        setInfoPage(null);
      },
    },
    {
      label: 'Open Help & Guides',
      run: () => {
        window.history.pushState(null, '', '/help');
        window.dispatchEvent(new PopStateEvent('popstate'));
        setInfoPage(null);
      },
    },
  ].filter((a) => !q || a.label.toLowerCase().includes(q));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--pp-border)] px-3 py-2.5">
          <Search className="h-4 w-4 text-[var(--pp-text-muted)]" />
          <input
            autoFocus
            type="text"
            placeholder="Search requests, collections, environments, or actions…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--pp-text)] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 space-y-3 overflow-y-auto p-3 text-xs">
          {matchedReqs.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Requests
              </div>
              {matchedReqs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    openRequestTab(r);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--pp-surface-elevated)]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Badge tone={methodTone(r.method)}>{r.method}</Badge>
                    <span className="truncate font-medium text-[var(--pp-text)]">{r.name}</span>
                  </div>
                  <span className="max-w-48 truncate font-mono text-[10px] text-[var(--pp-text-muted)]">
                    {r.urlTemplate}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {matchedCols.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Collections
              </div>
              {matchedCols.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setEditingCollectionId(c.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[var(--pp-surface-elevated)]"
                >
                  <span className="font-medium text-[var(--pp-text)]">{c.name}</span>
                  <span className="text-[10px] text-[var(--pp-text-muted)]">Settings</span>
                </button>
              ))}
            </div>
          ) : null}

          {matchedEnvs.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Switch Environment
              </div>
              {matchedEnvs.map((env) => (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => {
                    setActiveEnvironmentId(env.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[var(--pp-surface-elevated)]"
                >
                  <span className="font-medium text-[var(--pp-text)]">{env.name}</span>
                  <span className="text-[10px] text-[var(--pp-text-muted)]">{env.variables.length} vars</span>
                </button>
              ))}
            </div>
          ) : null}

          {actions.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Quick Actions
              </div>
              {actions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => {
                    a.run();
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[var(--pp-text)] hover:bg-[var(--pp-surface-elevated)]"
                >
                  <Command className="h-3.5 w-3.5 text-[var(--pp-accent)]" />
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
