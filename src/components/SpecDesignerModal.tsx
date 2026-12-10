import { buildSpecCiWorkflow } from '../api/ci-workflow.js';
import { DesignRulesSettings } from './DesignRulesSettings.js';
import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileCode2,
  Download,
  Upload,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { uiConfirm } from './DialogModal.js';
import { postpeckerApi } from '../api/client';
import { Badge, Button } from '../ui';

const DEFAULT_OPENAPI_TEMPLATE = `openapi: 3.1.0
info:
  title: SilkKite Sample API
  version: 1.0.0
  description: Designed in SilkKite OpenAPI Spec Designer
servers:
  - url: https://httpbin.org
paths:
  /get:
    get:
      summary: Inspect GET request
      tags:
        - Diagnostics
      parameters:
        - name: env
          in: query
          required: false
          schema:
            type: string
      responses:
        '200':
          description: Successful response
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/InspectResult'
components:
  schemas:
    InspectResult:
      type: object
      properties:
        url:
          type: string
`;

interface SpecDesignerModalProps {
  open: boolean;
  workspaceId: string;
  onClose: () => void;
  onCollectionSynced: () => void;
}

export function SpecDesignerModal({
  open,
  workspaceId,
  onClose,
  onCollectionSynced,
}: SpecDesignerModalProps) {
  const sessionToken = useAppStore(state => state.sessionToken);
  const [specs, setSpecs] = useState<
    Array<{
      id: string;
      name: string;
      format: 'yaml' | 'json';
      content: string;
      version: number;
      updatedAt: string;
    }>
  >([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('New OpenAPI Spec');
  const [format, setFormat] = useState<'yaml' | 'json'>('yaml');
  const [content, setContent] = useState(DEFAULT_OPENAPI_TEMPLATE);
  const [validation, setValidation] = useState<Awaited<ReturnType<typeof postpeckerApi.validateSpec>> | null>(
    null,
  );
  const [activeEndpointIdx, setActiveEndpointIdx] = useState(0);
  const [review, setReview] = useState<Awaited<ReturnType<typeof postpeckerApi.reviewSpec>> | null>(null);
  const [busy, setBusy] = useState(false);
  const loadedWorkspace = useRef('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !workspaceId) return;
    let current = true;
    const scope = `${sessionToken}:${workspaceId}`;
    if (loadedWorkspace.current !== scope) { setSpecs([]); setSelectedId(null); setName('New OpenAPI Spec'); setFormat('yaml'); setContent(DEFAULT_OPENAPI_TEMPLATE); setReview(null); setError(null); setStatusMsg(null); }
    void postpeckerApi.listSpecs(workspaceId).then(res => {
      if (!current) return;
      setSpecs(res.items);
      if (loadedWorkspace.current !== scope) {
        loadedWorkspace.current = scope;
        const first = res.items[0];
        setSelectedId(first?.id ?? null); setName(first?.name ?? 'New OpenAPI Spec');
        setFormat(first?.format ?? 'yaml'); setContent(first?.content ?? DEFAULT_OPENAPI_TEMPLATE);
        setReview(null); setError(null); setStatusMsg(null);
      }
    }).catch(err => { if (current) setError(err instanceof Error ? err.message : 'Could not load specifications.'); });
    return () => { current = false; };
  }, [open, workspaceId, sessionToken]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setValidation(null); setReview(null); setValidationError(null);
    const timer = setTimeout(() => {
      void postpeckerApi.validateSpec(content).then(result => { if (current) { setValidation(result); setActiveEndpointIdx(index => Math.max(0, Math.min(index, result.endpoints.length - 1))); } })
        .catch(err => { if (current) setValidationError(err instanceof Error ? err.message : 'Validation unavailable.'); });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [open, content]);

  if (!open) return null;

  const selectSpec = async (s: (typeof specs)[number]) => {
    if (busy) return;
    if (dirty && !await uiConfirm('Discard your unsaved specification changes?')) return;
    setSelectedId(s.id);
    setName(s.name);
    setFormat(s.format);
    setContent(s.content);
    setActiveEndpointIdx(0);
    setReview(null);
    setStatusMsg(null);
    setError(null);
  };

  const saved = specs.find(item => item.id === selectedId);
  const dirty = saved ? saved.content !== content || saved.name !== name || saved.format !== format : content !== DEFAULT_OPENAPI_TEMPLATE || name !== 'New OpenAPI Spec';
  const handleClose = async () => { if (busy) return; if (!dirty || await uiConfirm('Close without saving your specification changes?')) onClose(); };
  const handleNew = async () => {
    if (dirty && !await uiConfirm('Discard your unsaved specification changes?')) return;
    setSelectedId(null);
    setName('New OpenAPI Spec');
    setFormat('yaml');
    setContent(DEFAULT_OPENAPI_TEMPLATE);
    setStatusMsg(null);
    setError(null);
  };

  const handleSave = async () => {
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      if (selectedId) {
        await postpeckerApi.updateSpec(selectedId, { name, format, content, expectedVersion: saved?.version });
      } else {
        const created = await postpeckerApi.createSpec({ workspaceId, name, format, content });
        setSelectedId(created.id);
      }
      const res = await postpeckerApi.listSpecs(workspaceId);
      setSpecs(res.items);
      setStatusMsg('Specification saved.'); setReview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally { setBusy(false); }
  };

  const handleDelete = async (id: string) => {
    if (!await uiConfirm('Delete this saved specification? Unsaved changes to it will also be discarded.')) return;
    setBusy(true); setError(null);
    try {
      await postpeckerApi.deleteSpec(id);
      const res = await postpeckerApi.listSpecs(workspaceId); setSpecs(res.items);
      if (selectedId === id) { setSelectedId(null); setName('New OpenAPI Spec'); setContent(DEFAULT_OPENAPI_TEMPLATE); setFormat('yaml'); setReview(null); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete specification.'); }
    finally { setBusy(false); }
  };

  const handleSyncToCollection = async (openEndpoint = false) => {
    if (!validation?.valid || busy) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      let id = selectedId;
      if (!id) {
        const created = await postpeckerApi.createSpec({ workspaceId, name, format, content });
        id = created.id;
        setSelectedId(id);
      } else {
        await postpeckerApi.updateSpec(id, { name, format, content, expectedVersion: saved?.version });
      }
      const synced = await postpeckerApi.syncSpecToCollection(id);
      onCollectionSynced();
      const refreshed = await postpeckerApi.listSpecs(workspaceId); setSpecs(refreshed.items);
      if (openEndpoint && activeEndpoint) {
        const tree = await postpeckerApi.listWorkspaceTree(workspaceId);
        const path = activeEndpoint.path.replace(/\{([a-zA-Z0-9_.-]+)\}/g, '{{$1}}');
        const request = tree.requests.find(item => item.collectionId === synced.collection.id && item.method === activeEndpoint.method && item.urlTemplate.endsWith(path));
        if (request) { useAppStore.getState().setSidebarTab('collections'); useAppStore.getState().openRequestTab(request); onClose(); }
      }
      setStatusMsg(
        `Created "${synced.collection.name}" with ${synced.requestCount} requests. Each import creates a new collection.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally { setBusy(false); }
  };

  const activeEndpoint = validation?.endpoints[activeEndpointIdx];
  const handleReview = async () => {
    if (!selectedId) return;
    setBusy(true); setError(null);
    try { setReview(await postpeckerApi.reviewSpec(selectedId, content)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not review changes.'); }
    finally { setBusy(false); }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { void handleClose(); } }}
      aria-modal="true"
      aria-label="OpenAPI Spec Designer"
    >
      <div className="flex h-[90vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pp-border)] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <FileCode2 size={16} className="text-[var(--pp-accent)]" />
            <span className="text-sm font-semibold text-[var(--pp-text)]">
              API specifications
            </span>
            {validation && (
              <Badge tone={validation.valid ? 'success' : 'danger'}>
                {validation.valid ? (
                  <span className="flex items-center gap-1">
                    <CheckCircle2 size={11} /> Valid {validation.openApiVersion}
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <AlertTriangle size={11} /> {validation.issues.length} issue(s)
                  </span>
                )}
              </Badge>
            )}
          </div>
          <button
              type="button"
              onClick={() => void handleClose()}
              className="ml-auto rounded p-2 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)] sm:order-last sm:ml-0"
              aria-label="Close Spec Designer"
            >
              <X size={16} />
            </button>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-1 sm:justify-end">
            <Button size="sm" variant="secondary" disabled={busy || !selectedId || !validation?.valid} onClick={() => void handleReview()}>Review changes</Button>
            <Button size="sm" variant="secondary" onClick={() => void handleSave()} disabled={busy || !name.trim()}>
              <Save size={13} /> Save
            </Button>
            <Button size="sm" variant="primary" onClick={() => void handleSyncToCollection()} disabled={busy || !validation?.valid}>
              <RefreshCw size={13} /> Create collection
            </Button>
            <details className="relative">
              <summary className="cursor-pointer rounded-md border border-[var(--pp-border)] px-3 py-2 text-xs font-medium text-[var(--pp-text)] hover:bg-[var(--pp-surface-elevated)]">More actions</summary>
              <div onClick={event => { if ((event.target as HTMLElement).closest('button')) event.currentTarget.closest('details')?.removeAttribute('open'); }} className="absolute right-0 top-full z-20 mt-2 grid max-h-[55dvh] w-60 gap-1 overflow-y-auto rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 shadow-xl">
            <Button size="sm" variant="secondary" onClick={() => void handleNew()} disabled={busy}>
              <Plus size={13} /> New Spec
            </Button>
            {['OWNER', 'ADMIN'].includes(useAppStore.getState().userRole || '') ? <Button size="sm" variant="ghost" disabled={busy || !selectedId || dirty || !validation?.valid} onClick={async () => { if (!selectedId || !saved || !await uiConfirm(`Approve saved version ${saved.version} as the release baseline? Future changes will be compared against this version.`)) return; setBusy(true); try { await postpeckerApi.approveSpecBaseline(selectedId, saved.version); setReview(await postpeckerApi.reviewSpec(selectedId, content)); setStatusMsg('Release baseline approved.'); } catch (err) { setError(err instanceof Error ? err.message : 'Could not approve the baseline.'); } finally { setBusy(false); } }}>Approve baseline</Button> : null}
            <Button size="sm" variant="ghost" onClick={() => { const url = URL.createObjectURL(new Blob([buildSpecCiWorkflow()], { type: 'text/yaml' })); const link = document.createElement('a'); link.href = url; link.download = 'silkkite-release-review.yml'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setStatusMsg('Commit the draft at specs/openapi.yaml, approved baseline at specs/baseline.yaml and downloaded design rules at design-rules.json. Configure SILKKITE_RUNNER_IMAGE, then save this workflow under .github/workflows/.'); }}>Download CI workflow</Button>
            <Button size="sm" variant="ghost" disabled={busy || !selectedId} onClick={async () => { if (!selectedId) return; try { const { baseline } = await postpeckerApi.getSpecBaseline(selectedId); if (!baseline) { setError('Approve a saved baseline before downloading it for CI.'); return; } const url = URL.createObjectURL(new Blob([baseline.content], { type: 'text/plain' })); const link = document.createElement('a'); link.href = url; link.download = `baseline-v${baseline.version}.yaml`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (err) { setError(err instanceof Error ? err.message : 'Could not download baseline.'); } }}>Download baseline</Button>
            <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}><Upload size={13} /> Import file</Button>
            <input ref={fileRef} type="file" accept=".yaml,.yml,.json" className="hidden" aria-label="Import specification file" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; event.target.value = ''; if (file.size > 2_000_000) { setError('Choose a specification smaller than 2 MB.'); return; } if (dirty && !await uiConfirm('Replace unsaved specification changes with this file?')) return; try { const text = await file.text(); setSelectedId(null); setName(file.name.replace(/\.(ya?ml|json)$/i, '')); setFormat(file.name.endsWith('.json') ? 'json' : 'yaml'); setContent(text); setStatusMsg('File loaded as an unsaved draft.'); setError(null); } catch { setError('Could not read the selected file.'); } }} />
            <Button size="sm" variant="ghost" onClick={() => { const url = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/yaml' })); const link = document.createElement('a'); link.href = url; link.download = `${name.replace(/[^a-zA-Z0-9_-]/g, '-') || 'api'}.${format}`; link.click(); URL.revokeObjectURL(url); }}><Download size={13} /> Download</Button>
              </div>
            </details>
          </div>
        </div>

        <DesignRulesSettings key={`${workspaceId}:${sessionToken ? 'signed-in' : 'guest'}`} workspaceId={workspaceId} onSaved={() => setReview(null)} />
        {(error || validationError || statusMsg) && (
          <div
            className={`border-b border-[var(--pp-border)] px-4 py-1.5 text-xs ${
              error || validationError ? 'bg-[var(--pp-bg)] text-[var(--pp-danger)]' : 'bg-[var(--pp-bg)] text-[var(--pp-success)]'
            }`}
          >
            {error ?? validationError ?? statusMsg}
          </div>
        )}

        {/* 3-Column Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
          {/* Col 1: Specs & Outline Navigator */}
          <div className="lg:col-span-3 flex min-h-0 flex-col border-r border-[var(--pp-border)] bg-[var(--pp-bg)]">
            <div className="border-b border-[var(--pp-border)] p-2.5">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Saved Specifications
              </div>
              <div className="max-h-32 space-y-1 overflow-y-auto">
                {specs.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded px-2 py-1 text-xs cursor-pointer ${
                      selectedId === s.id
                        ? 'bg-[var(--sk-selected)] text-[var(--pp-accent)] font-medium'
                        : 'text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]'
                    }`}
                  >
                    <button type="button" disabled={busy} onClick={() => void selectSpec(s)} className="min-w-0 flex-1 truncate py-1 text-left">{s.name}</button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(s.id);
                      }}
                      className="text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                      disabled={busy}
                      aria-label={`Delete ${s.name}`}
                      title="Delete spec"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
                {specs.length === 0 && (
                  <div className="text-[11px] text-[var(--pp-text-muted)]">No saved specs yet.</div>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-3">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                  Endpoints ({validation?.endpoints.length ?? 0})
                </div>
                <div className="space-y-1">
                  {validation?.endpoints.map((ep, idx) => (
                    <button
                      key={`${ep.method}-${ep.path}-${idx}`}
                      type="button"
                      onClick={() => setActiveEndpointIdx(idx)}
                      className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs ${
                        activeEndpointIdx === idx
                          ? 'bg-[var(--pp-surface-elevated)] text-[var(--pp-text)] font-medium'
                          : 'text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]'
                      }`}
                    >
                      <span className="w-11 shrink-0 font-mono text-[11px] font-bold text-[var(--pp-accent)]">
                        {ep.method}
                      </span>
                      <span className="truncate font-mono text-[11px]">{ep.path}</span>
                    </button>
                  ))}
                </div>
              </div>

              {validation && validation.schemas.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                    $ref Schemas ({validation.schemas.length})
                  </div>
                  <div className="space-y-1">
                    {validation.schemas.map((sc) => (
                      <div
                        key={sc.name}
                        className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[11px] text-[var(--pp-text-muted)]"
                      >
                        #/components/schemas/{sc.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {validation && validation.issues.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--pp-danger)]">
                    Validation Issues
                  </div>
                  <div className="space-y-1">
                    {validation.issues.map((iss, i) => (
                      <div
                        key={i}
                        className="rounded border border-[var(--pp-danger)] bg-[var(--pp-bg)] p-1.5 text-[11px] text-[var(--pp-danger)]"
                      >
                        <div className="font-mono text-[11px]">{iss.path}</div>
                        <div>{iss.message}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Col 2: YAML/JSON Code Editor */}
          <div className="lg:col-span-5 flex min-h-80 flex-col border-r border-[var(--pp-border)]">
            <div className="flex items-center gap-2 border-b border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2">
              <Code2 size={13} className="text-[var(--pp-text-muted)]" />
              <input
                type="text"
                disabled={busy}
                aria-label="Specification name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-7 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 text-xs text-[var(--pp-text)]"
                placeholder="Spec Name"
              />
              <select
                disabled={busy}
                aria-label="Specification format"
                value={format}
                onChange={async (event) => { const next = event.target.value as 'yaml' | 'json'; setBusy(true); setError(null); try { const converted = await postpeckerApi.formatSpec(content, next); setContent(converted.content); setFormat(converted.format); } catch (err) { setError(err instanceof Error ? err.message : 'Could not convert specification.'); } finally { setBusy(false); } }}
                className="h-7 w-24 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 text-xs text-[var(--pp-text)]"
              >
                <option value="yaml">YAML</option>
                <option value="json">JSON</option>
              </select>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-[var(--pp-bg)] p-3 font-mono text-xs leading-5 text-[var(--pp-text)] focus:outline-none"
              disabled={busy}
              aria-label="OpenAPI Specification Editor"
            />
          </div>

          {/* Col 3: Live Scalar-Style Reference Preview + Try It Out */}
          <div className="lg:col-span-4 flex min-h-0 flex-col overflow-y-auto bg-[var(--pp-surface)] p-4 space-y-4">
            <div className="space-y-2 border-b border-[var(--pp-border)] pb-3 text-xs">
              <h3 className="m-0 font-semibold text-[var(--pp-text)]">Design review</h3>
              <p className="text-[var(--pp-text-muted)]">{selectedId ? `${dirty ? 'Unsaved changes' : `Saved v${saved?.version ?? 1}`} · Compare this draft with the approved baseline, or the saved design when no baseline exists.` : 'Save this specification to establish a baseline for change review.'}</p>
              {review ? <div role="status" className="space-y-3"><p>{review.message}</p>{review.baseline ? <p>Compared with {review.baseline.kind} v{review.baseline.version}.</p> : null}{review.gate ? <Badge tone={review.gate.passed ? 'success' : 'warning'}>{review.gate.passed ? 'Release checks passed' : 'Review required before release'}</Badge> : null}{review.governance?.length ? <div className="space-y-2"><h4 className="font-medium">Design rules</h4>{review.governance.map((issue, index) => <p key={index}><code>{issue.path}</code> · {issue.message}</p>)}</div> : null}{review.affectedRequests?.length ? <div className="space-y-2"><h4 className="font-medium">Affected requests</h4>{review.affectedRequests.map(request => <p key={request.id}>{request.method} {request.name} · {request.hasAssertions ? 'Assertions available' : 'Add regression assertions'}</p>)}</div> : null}<p className="break-all font-mono text-xs">postpecker check-spec draft.yaml --baseline baseline.yaml --out-json review.json</p>{review.comparable && !review.changes.length ? <p>No endpoint changes detected.</p> : null}{review.changes.map(change => <div key={change.endpoint} className="border-t border-[var(--pp-border)] pt-2"><div className="flex flex-wrap items-center gap-2"><Badge tone={change.attention ? 'warning' : 'neutral'}>{change.kind}</Badge><code>{change.endpoint}</code></div><ul className="mt-2 list-disc space-y-1 pl-4">{change.details.map(detail => <li key={detail}>{detail}</li>)}</ul></div>)}</div> : null}
              <p className="text-[var(--pp-text-muted)]">Creating a collection makes a new copy. Open as request also creates a collection, then opens the endpoint for editing; it does not send traffic.</p>
            </div>
            {validation ? (
              <>
                <div className="border-b border-[var(--pp-border)] pb-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[var(--pp-text)]">{validation.title}</h3>
                    <Badge tone="neutral">v{validation.version}</Badge>
                  </div>
                  {validation.servers.length > 0 && (
                    <div className="mt-1.5 font-mono text-[11px] text-[var(--pp-text-muted)]">
                      Server: {validation.servers[0]}
                    </div>
                  )}
                </div>

                {activeEndpoint ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge tone="info">{activeEndpoint.method}</Badge>
                          <code className="text-xs font-semibold text-[var(--pp-text)]">
                            {activeEndpoint.path}
                          </code>
                        </div>
                        <div className="mt-1 text-xs text-[var(--pp-text-muted)]">
                          {activeEndpoint.summary}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void handleSyncToCollection(true)}
                        disabled={busy || !validation.valid}
                      >
                        {busy ? 'Preparing…' : 'Open as request'}
                      </Button>
                    </div>

                    {activeEndpoint.parameters.length > 0 && (
                      <div className="rounded-lg border border-[var(--pp-border)] p-2.5">
                        <div className="mb-1.5 text-[11px] font-semibold text-[var(--pp-text-muted)]">
                          Parameters
                        </div>
                        <div className="space-y-1">
                          {activeEndpoint.parameters.map((p, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between text-xs font-mono"
                            >
                              <span className="text-[var(--pp-text)]">
                                {p.name} <span className="text-[var(--pp-text-muted)]">({p.in})</span>
                              </span>
                              <span className="text-[11px] text-[var(--pp-accent)]">
                                {p.type ?? 'string'}
                                {p.required ? ' *' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeEndpoint.requestBodySchema !== undefined && (
                      <div className="rounded-lg border border-[var(--pp-border)] p-2.5">
                        <div className="mb-1 text-[11px] font-semibold text-[var(--pp-text-muted)]">
                          Request Body Schema
                        </div>
                        <pre className="max-h-36 overflow-auto font-mono text-[11px] text-[var(--pp-text-muted)]">
                          {JSON.stringify(activeEndpoint.requestBodySchema, null, 2)}
                        </pre>
                      </div>
                    )}

                    {activeEndpoint.responses.length > 0 && (
                      <div className="rounded-lg border border-[var(--pp-border)] p-2.5 space-y-2">
                        <div className="text-[11px] font-semibold text-[var(--pp-text-muted)]">Responses</div>
                        {activeEndpoint.responses.map((r) => (
                          <div key={r.status} className="space-y-1">
                            <div className="flex items-center gap-2 text-xs">
                              <Badge tone={r.status.startsWith('2') ? 'success' : 'neutral'}>
                                {r.status}
                              </Badge>
                              <span className="text-[var(--pp-text-muted)]">{r.description}</span>
                            </div>
                            {r.schema !== undefined && (
                              <pre className="max-h-32 overflow-auto rounded bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text-muted)]">
                                {JSON.stringify(r.schema, null, 2)}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    )}


                  </div>
                ) : (
                  <div className="text-xs text-[var(--pp-text-muted)]">
                    Add paths to your OpenAPI document to preview endpoints.
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-[var(--pp-text-muted)]">Parsing specification…</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
