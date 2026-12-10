import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { VariableEntry } from '../contracts/index.js';
import { Button } from '../ui/index.js';
import { safeUuid } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

export function GlobalVarsModal() {
  const {
    activeWorkspaceId,
    globalModalOpen,
    setGlobalModalOpen,
    globalVariablesByWorkspace,
    setGlobalVariables,
  } = useAppStore();

  const [variables, setVariables] = useState<VariableEntry[]>([]);

  useEffect(() => {
    if (!globalModalOpen) return;
    setVariables(globalVariablesByWorkspace[activeWorkspaceId] ?? []);
  }, [globalModalOpen, activeWorkspaceId, globalVariablesByWorkspace]);

  if (!globalModalOpen) return null;

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setGlobalModalOpen(false); } }}
      aria-label="Global variables"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">Global Variables</h2>
            <p className="text-[11px] text-[var(--pp-text-muted)]">
              Available across all collections in this workspace (lowest precedence)
            </p>
          </div>
          <button
            type="button"
            aria-label="Close global variables"
            onClick={() => setGlobalModalOpen(false)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--pp-text-muted)]">Workspace Globals ({variables.length})</span>
            <Button
              size="sm"
              onClick={() =>
                setVariables((prev) => [
                  ...prev,
                  { id: safeUuid(), key: '', value: '', isSecret: false, enabled: true },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Add variable
            </Button>
          </div>
          {variables.length === 0 ? (
            <p className="py-4 text-center text-[var(--pp-text-muted)]">No global variables yet.</p>
          ) : null}
          {variables.map((entry, idx) => (
            <div key={entry.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                aria-label={`Enable global variable ${idx + 1}`}
                checked={entry.enabled}
                onChange={(e) =>
                  setVariables((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item)),
                  )
                }
              />
              <input
                type="text"
                placeholder="Key"
                value={entry.key}
                onChange={(e) =>
                  setVariables((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                  )
                }
                className="w-44 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
              />
              <input
                type={entry.isSecret ? 'password' : 'text'}
                placeholder="Value"
                value={entry.value}
                onChange={(e) =>
                  setVariables((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                  )
                }
                className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]"
              />
              <label className="flex items-center gap-1 text-[11px] text-[var(--pp-text-muted)]">
                <input
                  type="checkbox"
                  checked={entry.isSecret}
                  onChange={(e) =>
                    setVariables((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, isSecret: e.target.checked } : item)),
                    )
                  }
                />
                Secret
              </label>
              <button
                type="button"
                aria-label={`Remove global variable ${idx + 1}`}
                onClick={() => setVariables((prev) => prev.filter((_, i) => i !== idx))}
                className="p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--pp-border)] px-4 py-3">
          <Button variant="ghost" onClick={() => setGlobalModalOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setGlobalVariables(activeWorkspaceId, variables.filter((v) => v.key.trim() !== ''));
              setGlobalModalOpen(false);
            }}
          >
            Save Globals
          </Button>
        </div>
      </div>
    </div>
  );
}
