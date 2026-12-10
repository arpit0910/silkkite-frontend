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
    openTabs,
    activeTabId,
    activeWorkspaceId,
    theme,
    setTheme,
    density,
    setDensity,
    responseLayout,
    setResponseLayout,
    setActiveEnvironmentId,
    setEditingCollectionId,
    setImportModalOpen,
    setInfoPage,
  } = useAppStore();

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const previous = document.activeElement as HTMLElement | null;
    return () => { if (previous?.isConnected) previous.focus(); };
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
  const recentIds = [activeTabId, ...openTabs.map(tab => tab.id).reverse()];
  const matchedReqs = [...requests].filter(request => request.workspaceId === activeWorkspaceId)
    .sort((a, b) => {
      const left = recentIds.indexOf(a.id), right = recentIds.indexOf(b.id);
      return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
    })
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.urlTemplate.toLowerCase().includes(q) || r.method.toLowerCase().includes(q))
    .slice(0, 8);
  const matchedCols = collections
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .slice(0, 5);
  const matchedEnvs = environments
    .filter((e) => !q || e.name.toLowerCase().includes(q))
    .slice(0, 5);

  const requestAction = (action: string) => typeof document === 'undefined' ? undefined : document.querySelector<HTMLButtonElement>(`[data-request-action="${action}"]`);
  const actions: Array<{ label: string; run: () => void; disabled?: boolean; shortcut?: string }> = [
    { label: 'Send current request', shortcut: 'Ctrl/Cmd + Enter', disabled: !requestAction('send') || requestAction('send')?.disabled, run: () => requestAction('send')?.click() },
    { label: 'Save current request', shortcut: 'Ctrl/Cmd + S', disabled: !requestAction('save') || requestAction('save')?.disabled, run: () => requestAction('save')?.click() },
    { label: `Use ${theme === 'dark' ? 'light' : 'dark'} theme`, run: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
    { label: `Use ${density === 'compact' ? 'comfortable' : 'compact'} density`, run: () => setDensity(density === 'compact' ? 'comfortable' : 'compact') },
    { label: `Use ${responseLayout === 'split' ? 'stacked' : 'side by side'} response layout`, run: () => setResponseLayout(responseLayout === 'split' ? 'stacked' : 'split') },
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
        onKeyDown={(event) => {
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-command-item]:not(:disabled)'));
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            items[index < 0 ? event.key === 'ArrowDown' ? 0 : items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
          } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
            event.preventDefault(); items[0]?.click();
          } else if (event.key === 'Tab') {
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, button:not(:disabled)'));
            if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
            else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-[var(--pp-border)] px-3 py-2.5">
          <Search className="h-4 w-4 text-[var(--pp-text-muted)]" />
          <input
            autoFocus
            type="text"
            aria-label="Search commands and requests"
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

        {matchedReqs.length + matchedCols.length + matchedEnvs.length + actions.length === 0 ? <p role="status" className="px-5 py-4 text-sm text-[var(--pp-text-muted)]">No matching requests or actions.</p> : null}
        <div className="max-h-80 space-y-3 overflow-y-auto p-3 text-xs">
          {matchedReqs.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                {q ? 'Requests' : 'Open and recent requests'}
              </div>
              {matchedReqs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  data-command-item
                  onClick={() => {
                    openRequestTab(r);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--pp-surface-elevated)] focus:bg-[var(--sk-selected)] disabled:opacity-50"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Badge tone={methodTone(r.method)}>{r.method}</Badge>
                    <span className="truncate font-medium text-[var(--pp-text)]">{r.name}</span>
                  </div>
                  <span className="max-w-48 truncate font-mono text-xs text-[var(--pp-text-muted)]">
                    {r.urlTemplate}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {matchedCols.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Collections
              </div>
              {matchedCols.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-command-item
                  onClick={() => {
                    setEditingCollectionId(c.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[var(--pp-surface-elevated)] focus:bg-[var(--sk-selected)] disabled:opacity-50"
                >
                  <span className="font-medium text-[var(--pp-text)]">{c.name}</span>
                  <span className="text-xs text-[var(--pp-text-muted)]">Settings</span>
                </button>
              ))}
            </div>
          ) : null}

          {matchedEnvs.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Switch Environment
              </div>
              {matchedEnvs.map((env) => (
                <button
                  key={env.id}
                  type="button"
                  data-command-item
                  onClick={() => {
                    setActiveEnvironmentId(env.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-[var(--pp-surface-elevated)] focus:bg-[var(--sk-selected)] disabled:opacity-50"
                >
                  <span className="font-medium text-[var(--pp-text)]">{env.name}</span>
                  <span className="text-xs text-[var(--pp-text-muted)]">{env.variables.length} vars</span>
                </button>
              ))}
            </div>
          ) : null}

          {actions.length > 0 ? (
            <div className="space-y-1">
              <div className="px-2 text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Quick Actions
              </div>
              {actions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  disabled={a.disabled}
                  data-command-item
                  onClick={() => {
                    a.run();
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[var(--pp-text)] hover:bg-[var(--pp-surface-elevated)] focus:bg-[var(--sk-selected)] disabled:opacity-50"
                >
                  <Command className="h-3.5 w-3.5 text-[var(--pp-accent)]" />
                  <span>{a.label}</span>{a.shortcut ? <kbd className="ml-auto text-xs text-[var(--pp-text-muted)]">{a.shortcut}</kbd> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
