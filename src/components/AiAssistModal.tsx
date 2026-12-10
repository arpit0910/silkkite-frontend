import { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { buildAiDiagnostics } from '../api/ai-assistance.js';
import { useAppStore } from '../store/useAppStore.js';
import { Button } from '../ui/index.js';

type Mode = Parameters<typeof postpeckerApi.aiGenerate>[0]['mode'];
type Result = Awaited<ReturnType<typeof postpeckerApi.aiGenerate>>;
export function AiAssistModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openTabs, activeTabId, sessionToken, responsesByRequestId, successfulBaselinesByRequestId } = useAppStore();
  const activeTab = openTabs.find(tab => tab.id === activeTabId);
  const response = activeTab ? responsesByRequestId[activeTab.id] : undefined;
  const [regressionDraft, setRegressionDraft] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('debug');
  const [prompt, setPrompt] = useState('Explain the likely cause of this request failure and suggest the next checks.');
  const [apiKey, setApiKey] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [applied, setApplied] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    controller.current?.abort(); setLoading(false); setResult(null); setError(''); setNote(''); setRegressionDraft(null);
    setApiKey('');
    if (open) { setMode('debug'); setPrompt('Explain the likely cause of this request failure and suggest the next checks.'); }
    return () => controller.current?.abort();
  }, [open, activeTabId, sessionToken]);
  if (!open) return null;
  const diagnostics = includeContext && activeTab && response ? buildAiDiagnostics(activeTab.draft, response, successfulBaselinesByRequestId[activeTab.id]) : undefined;
  const input = 'w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-sm text-[var(--pp-text)]';
  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!prompt.trim() || loading) return;
    const pending = new AbortController(); controller.current = pending;
    setLoading(true); setError(''); setNote(''); setApplied(false); setResult(null); setSourceId(activeTab?.id ?? null);
    try {
      const generated = await postpeckerApi.aiGenerate({ mode, prompt: prompt.trim(), apiKey: apiKey.trim() || undefined, diagnostics: mode === 'debug' ? diagnostics : undefined }, pending.signal);
      if (!pending.signal.aborted) setResult(generated);
    } catch (err) { if (!pending.signal.aborted) setError(err instanceof Error ? err.message : 'Could not generate assistance.'); }
    finally { if (controller.current === pending) { controller.current = null; setLoading(false); } }
  };
  const apply = () => {
    if (!result || !activeTab || applied || sourceId !== activeTab.id) return;
    setApplied(true);
    if (result.mode === 'tests') {
      useAppStore.getState().updateActiveDraft(request => ({ ...request, scripts: { ...request.scripts, postResponse: { ...request.scripts.postResponse, code: [request.scripts.postResponse.code.trimEnd(), result.output].filter(Boolean).join('\n\n'), approved: false } } }));
      setNote('Assertions appended to the draft. Review and approve the post-response script before running.');
    } else if (result.mode === 'request' && result.requestDraft) {
      const draft = result.requestDraft;
      useAppStore.getState().updateActiveDraft(request => ({ ...request, name: draft.name || request.name, method: draft.method || request.method, urlTemplate: draft.urlTemplate || request.urlTemplate, body: draft.bodyRaw !== undefined ? { mode: 'raw', raw: draft.bodyRaw, language: 'json' } : request.body }));
      setNote('Request fields updated in your local draft. Review and save before sharing.');
    }
  };
  return <div onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label="SilkKite AI Assistant" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
    <form onSubmit={generate} className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] text-[var(--pp-text)]">
      <div className="flex items-center justify-between border-b border-[var(--pp-border)] p-4"><h2 className="m-0 flex items-center gap-2 text-base font-semibold"><Sparkles size={18} /> Request assistant</h2><button type="button" aria-label="Close AI Assistant" onClick={onClose} className="rounded p-2 text-[var(--pp-text-muted)]"><X size={18} /></button></div>
      <div className="space-y-4 overflow-y-auto p-4">
        <p className="m-0 text-sm leading-relaxed text-[var(--pp-text-muted)]">Debug a failed run, draft a request, or prepare tests. Built-in diagnostic rules work without a model; a configured model can also interpret your description.</p>
        <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm"><span>Task</span><select aria-label="Assistant task" className={input} value={mode} onChange={event => { setMode(event.target.value as Mode); setPrompt(event.target.value === 'debug' ? 'Explain the likely cause of this request failure and suggest the next checks.' : ''); setResult(null); setNote(''); setRegressionDraft(null); }} disabled={loading}><option value="debug">Debug a request</option><option value="request">Draft a request</option><option value="tests">Draft response assertions</option><option value="openapi">Draft an OpenAPI specification</option></select></label><label className="space-y-1 text-sm"><span>Model API key (optional)</span><input className={input} type="password" autoComplete="off" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder="Uses deployment configuration if blank" /></label></div>
        {mode === 'debug' ? <div className="space-y-2 rounded-lg border border-[var(--pp-border)] p-3 text-sm"><p className="m-0 font-medium">{activeTab ? activeTab.draft.name : 'No request selected'}</p><p className="m-0 text-[var(--pp-text-muted)]">{response ? `${response.executionMode} · ${response.statusCode ? `HTTP ${response.statusCode}` : response.error?.code || response.status}` : 'Send a request first to include a diagnostic summary, or describe the failure below.'}</p><label className="flex items-start gap-2"><input type="checkbox" checked={includeContext} onChange={event => setIncludeContext(event.target.checked)} disabled={!response} /><span>Include diagnostic summary. URLs, headers, bodies and tokens are excluded.</span></label>{diagnostics ? <details className="text-xs text-[var(--pp-text-muted)]"><summary className="cursor-pointer">Preview shared metadata</summary><pre className="overflow-auto pt-2">{JSON.stringify(diagnostics, null, 2)}</pre></details> : null}</div> : null}
        {mode === 'debug' && activeTab && successfulBaselinesByRequestId[activeTab.id] ? <section className="space-y-2 border-t border-[var(--pp-border)] pt-3">
          <p className="text-xs text-[var(--pp-text-muted)]">A successful run from this browser session is available for comparison. Only status, duration, size and execution mode are shared.</p>
          <Button size="sm" variant="ghost" onClick={() => { const baseline = successfulBaselinesByRequestId[activeTab.id]!; setRegressionDraft(`pm.test("Matches successful status", () => { pm.response.to.have.status(${baseline.statusCode}); });`); }}>Review baseline assertion</Button>
          {regressionDraft !== null ? <><label className="block space-y-1 text-sm"><span>Edit regression assertions before appending</span><textarea aria-label="Baseline regression assertions" rows={4} value={regressionDraft} onChange={event => setRegressionDraft(event.target.value)} className={`${input} font-mono text-xs`} /></label><Button size="sm" disabled={!regressionDraft.trim()} onClick={() => { const id = activeTab.id; useAppStore.getState().updateActiveDraft(draft => draft.id === id ? { ...draft, scripts: { ...draft.scripts, postResponse: { ...draft.scripts.postResponse, code: `${draft.scripts.postResponse.code}\n${regressionDraft}`.trim(), approved: false } } } : draft); setRegressionDraft(null); setNote('Assertions appended to the current draft. Review and approve the script before executing it.'); }}>Append reviewed assertions</Button></> : null}
        </section> : null}
        <label className="block space-y-1 text-sm"><span>{mode === 'debug' ? 'What did you expect, and what happened?' : 'Describe the artifact you need'}</span><textarea placeholder={mode === 'tests' ? 'For example: assert status 201 and that data.id exists.' : mode === 'openapi' ? 'Describe resources, operations and schemas.' : mode === 'request' ? 'For example: POST http://localhost:3000/orders with a JSON order body.' : 'Describe the expected behavior and observed error.'} rows={3} maxLength={20_000} value={prompt} onChange={event => setPrompt(event.target.value)} className={input} /></label>
        <p className="m-0 text-xs leading-relaxed text-[var(--pp-text-muted)]">Your prompt and selected diagnostic summary are sent to the deployment’s configured model when available. Do not paste passwords or tokens. Model keys are cleared when this panel closes.</p>
        {error ? <p role="alert" className="text-sm text-[var(--pp-danger)]">{error}</p> : null}
        {note ? <p role="status" className="text-sm text-[var(--pp-success)]">{note}</p> : null}
        {result ? <section className="space-y-3 border-t border-[var(--pp-border)] pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="m-0 text-xs text-[var(--pp-text-muted)]">{result.provider === 'builtin' ? result.mode === 'debug' ? 'Built-in diagnostic rules' : 'Built-in starter template' : 'Configured model'}</p><div className="flex gap-2"><Button size="sm" variant="ghost" onClick={async () => { try { await navigator.clipboard.writeText(result.output); setNote('Output copied.'); } catch { setError('Could not copy. Select and copy the output manually.'); } }}>Copy</Button>{activeTab && sourceId === activeTab.id && !applied && (result.mode === 'tests' || result.mode === 'request' && result.requestDraft) ? <Button size="sm" onClick={apply}>{result.mode === 'tests' ? 'Append assertions to draft' : 'Apply request fields'}</Button> : null}</div></div>{result.warning ? <p role="status" className="text-sm text-[var(--pp-warning)]">{result.warning}</p> : null}{result.mode === 'debug' ? <div className="space-y-4 rounded-lg bg-[var(--pp-bg)] p-4 text-sm leading-relaxed">{result.output.split(/\n\n(?=## )/).map((section, index) => { const lines = section.split('\n'); const heading = lines[0]?.startsWith('## ') ? lines.shift()!.slice(3) : ''; return <section key={index} className="space-y-2">{heading ? <h3 className="m-0 text-sm font-semibold">{heading}</h3> : null}<p className="m-0 whitespace-pre-wrap break-words">{lines.join('\n')}</p></section>; })}</div> : <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--pp-bg)] p-3 font-mono text-xs leading-relaxed">{result.output}</pre>}</section> : null}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--pp-border)] p-4"><Button size="sm" variant="ghost" onClick={onClose}>Close</Button><Button type="submit" size="sm" variant="primary" disabled={loading || !prompt.trim()}>{loading ? 'Working…' : mode === 'debug' ? 'Analyze request' : 'Generate draft'}</Button></div>
    </form>
  </div>;
}
