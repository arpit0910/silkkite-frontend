import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Button } from '../ui/index.js';
import { safeUuid } from '../api/client.js';
import { useAppStore, type CookieItem } from '../store/useAppStore.js';

export function CookieModal() {
  const { cookieModalOpen, setCookieModalOpen, cookies, setCookies } = useAppStore();
  const [draft, setDraft] = useState<CookieItem[]>([]);

  useEffect(() => {
    if (!cookieModalOpen) return;
    setDraft(cookies);
  }, [cookieModalOpen, cookies]);

  if (!cookieModalOpen) return null;

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setCookieModalOpen(false); } }}
      aria-label="Cookie manager"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">Manage Cookies</h2>
            <p className="text-[11px] text-[var(--pp-text-muted)]">
              Domain cookies automatically sent with matching requests when Send Cookies is enabled
            </p>
          </div>
          <button
            type="button"
            aria-label="Close cookie manager"
            onClick={() => setCookieModalOpen(false)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--pp-text-muted)]">Stored Cookies ({draft.length})</span>
            <div className="flex items-center gap-2">
              {draft.length > 0 ? (
                <Button size="sm" variant="ghost" onClick={() => setDraft([])}>
                  Clear All
                </Button>
              ) : null}
              <Button
                size="sm"
                onClick={() =>
                  setDraft((prev) => [
                    ...prev,
                    { id: safeUuid(), domain: 'localhost', name: '', value: '', path: '/' },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add cookie
              </Button>
            </div>
          </div>
          {draft.length === 0 ? (
            <p className="py-4 text-center text-[var(--pp-text-muted)]">No cookies stored yet.</p>
          ) : null}
          {draft.map((item, idx) => (
            <div key={item.id} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Domain (e.g. api.example.com)"
                value={item.domain}
                onChange={(e) =>
                  setDraft((prev) => prev.map((c, i) => (i === idx ? { ...c, domain: e.target.value } : c)))
                }
                className="w-40 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
              />
              <input
                type="text"
                placeholder="Name"
                value={item.name}
                onChange={(e) =>
                  setDraft((prev) => prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)))
                }
                className="w-36 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
              />
              <input
                type="text"
                placeholder="Value"
                value={item.value}
                onChange={(e) =>
                  setDraft((prev) => prev.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c)))
                }
                className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
              />
              <button
                type="button"
                aria-label={`Remove cookie ${idx + 1}`}
                onClick={() => setDraft((prev) => prev.filter((_, i) => i !== idx))}
                className="p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--pp-border)] px-4 py-3">
          <Button variant="ghost" onClick={() => setCookieModalOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setCookies(draft.filter((c) => c.domain.trim() !== '' && c.name.trim() !== ''));
              setCookieModalOpen(false);
            }}
          >
            Save Cookies
          </Button>
        </div>
      </div>
    </div>
  );
}
