import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { Button } from '../ui/index.js';

interface AiAssistModalProps {
  open: boolean;
  onClose: () => void;
}

export function AiAssistModal({ open, onClose }: AiAssistModalProps) {
  const { openTabs, activeTabId, updateActiveDraft } = useAppStore();
  const activeTab = openTabs.find((t) => t.id === activeTabId) ?? null;

  const [mode, setMode] = useState<'request' | 'tests' | 'openapi'>('request');
  const [prompt, setPrompt] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof postpeckerApi.aiGenerate>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appliedNote, setAppliedNote] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setAppliedNote(null);
    try {
      const res = await postpeckerApi.aiGenerate({
        mode,
        prompt: prompt.trim(),
        apiKey: apiKey.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI generation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyToActiveRequest = () => {
    if (!result || !activeTab) return;
    if (result.mode === 'tests') {
      updateActiveDraft((req) => ({
        ...req,
        scripts: {
          ...req.scripts,
          postResponse: { ...req.scripts.postResponse, code: result.output, approved: true },
        },
      }));
      setAppliedNote('Applied generated pm.test assertions to active request.');
    } else if (result.mode === 'request' && result.requestDraft) {
      const d = result.requestDraft;
      updateActiveDraft((req) => ({
        ...req,
        name: d.name || req.name,
        method: d.method || req.method,
        urlTemplate: d.urlTemplate || req.urlTemplate,
        body: d.bodyRaw
          ? { mode: 'raw', raw: d.bodyRaw, language: 'json' }
          : req.body,
      }));
      setAppliedNote('Applied generated request draft to active tab.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SilkKite AI Assistant"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <form
        onSubmit={handleGenerate}
        className="w-full max-w-2xl space-y-4 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--pp-accent)]" />
            <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">SilkKite AI Assistant</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1.5 block font-medium text-[var(--pp-text-muted)]">Generation Mode</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'request' | 'tests' | 'openapi')}
              className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)]"
            >
              <option value="request">HTTP Request Draft</option>
              <option value="tests">pm.test() Assertion Script</option>
              <option value="openapi">OpenAPI 3.1 YAML Spec</option>
            </select>
          </label>
          <label className="block text-xs">
            <span className="mb-1.5 block font-medium text-[var(--pp-text-muted)]">
              OpenAI-Compatible API Key (optional)
            </span>
            <input
              type="password"
              placeholder="Uses built-in generator if blank"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)]"
            />
          </label>
        </div>

        <label className="block text-xs">
          <span className="mb-1.5 block font-medium text-[var(--pp-text-muted)]">Describe what you need</span>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              mode === 'tests'
                ? 'e.g. Verify status 200, response under 500ms, and JSON data.token exists'
                : mode === 'openapi'
                  ? 'e.g. OpenAPI 3.1 spec for managing invoices and customers'
                  : 'e.g. POST to /api/v1/orders to create a new order'
            }
            className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)]"
          />
        </label>

        {error ? <div className="rounded bg-rose-500/15 p-2 text-xs text-rose-500">{error}</div> : null}
        {appliedNote ? <div className="rounded bg-emerald-500/15 p-2 text-xs text-emerald-500">{appliedNote}</div> : null}

        {result ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--pp-text-muted)]">
              <span>Provider: {result.provider}</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void navigator.clipboard?.writeText(result.output)}
                >
                  Copy
                </Button>
                {activeTab && (result.mode === 'request' || result.mode === 'tests') ? (
                  <Button type="button" size="sm" variant="secondary" onClick={handleApplyToActiveRequest}>
                    Apply to Active Request
                  </Button>
                ) : null}
              </div>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 font-mono text-[11px] text-[var(--pp-text)]">
              {result.output}
            </pre>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--pp-border)] pt-3">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" size="sm" variant="primary" disabled={loading || !prompt.trim()}>
            <Sparkles className="h-3.5 w-3.5" /> {loading ? 'Generating…' : 'Generate'}
          </Button>
        </div>
      </form>
    </div>
  );
}
