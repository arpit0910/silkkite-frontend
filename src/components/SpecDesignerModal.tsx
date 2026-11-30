import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileCode2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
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
  const [tryOutput, setTryOutput] = useState<string | null>(null);
  const [trying, setTrying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !workspaceId) return;
    void (async () => {
      try {
        const res = await postpeckerApi.listSpecs(workspaceId);
        setSpecs(res.items);
        if (res.items.length > 0 && !selectedId) {
          const first = res.items[0]!;
          setSelectedId(first.id);
          setName(first.name);
          setFormat(first.format);
          setContent(first.content);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
  }, [open, workspaceId]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void postpeckerApi
        .validateSpec(content)
        .then(setValidation)
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [open, content]);

  if (!open) return null;

  const selectSpec = (s: (typeof specs)[number]) => {
    setSelectedId(s.id);
    setName(s.name);
    setFormat(s.format);
    setContent(s.content);
    setActiveEndpointIdx(0);
    setTryOutput(null);
    setStatusMsg(null);
    setError(null);
  };

  const handleNew = () => {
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
    try {
      if (selectedId) {
        await postpeckerApi.updateSpec(selectedId, { name, format, content });
      } else {
        const created = await postpeckerApi.createSpec({ workspaceId, name, format, content });
        setSelectedId(created.id);
      }
      const res = await postpeckerApi.listSpecs(workspaceId);
      setSpecs(res.items);
      setStatusMsg('Specification saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async (id: string) => {
    await postpeckerApi.deleteSpec(id);
    const res = await postpeckerApi.listSpecs(workspaceId);
    setSpecs(res.items);
    if (selectedId === id) handleNew();
  };

  const handleSyncToCollection = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      let id = selectedId;
      if (!id) {
        const created = await postpeckerApi.createSpec({ workspaceId, name, format, content });
        id = created.id;
        setSelectedId(id);
      } else {
        await postpeckerApi.updateSpec(id, { name, format, content });
      }
      const synced = await postpeckerApi.syncSpecToCollection(id);
      onCollectionSynced();
      setStatusMsg(
        `Synced "${synced.collection.name}" (${synced.requestCount} requests) to workspace.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const activeEndpoint = validation?.endpoints[activeEndpointIdx];

  const handleTryItOut = async () => {
    if (!activeEndpoint) return;
    setTrying(true);
    setTryOutput(null);
    try {
      const base = (validation?.servers[0] ?? 'https://httpbin.org').replace(/\/+$/, '');
      const url = `${base}${activeEndpoint.path.startsWith('/') ? '' : '/'}${activeEndpoint.path}`;
      const res = await fetch(url, { method: activeEndpoint.method });
      const text = await res.text();
      setTryOutput(`HTTP ${res.status} ${res.statusText}\n\n${text.slice(0, 2000)}`);
    } catch (err) {
      setTryOutput(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTrying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="OpenAPI Spec Designer"
    >
      <div className="flex h-[90vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <FileCode2 size={16} className="text-accent" />
            <span className="text-sm font-semibold text-text-primary">
              OpenAPI Spec Designer & Live 3-Column Preview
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
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={handleNew}>
              <Plus size={13} /> New Spec
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void handleSave()}>
              <Save size={13} /> Save
            </Button>
            <Button size="sm" variant="primary" onClick={() => void handleSyncToCollection()}>
              <RefreshCw size={13} /> Sync to Collection
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-text-muted hover:bg-bg-hover hover:text-text-primary"
              aria-label="Close Spec Designer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {(error || statusMsg) && (
          <div
            className={`border-b border-border-subtle px-4 py-1.5 text-xs ${
              error ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success'
            }`}
          >
            {error ?? statusMsg}
          </div>
        )}

        {/* 3-Column Body */}
        <div className="grid min-h-0 flex-1 grid-cols-12">
          {/* Col 1: Specs & Outline Navigator */}
          <div className="col-span-3 flex min-h-0 flex-col border-r border-border-subtle bg-bg-panel/40">
            <div className="border-b border-border-subtle p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Saved Specifications
              </div>
              <div className="max-h-32 space-y-1 overflow-y-auto">
                {specs.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded px-2 py-1 text-xs cursor-pointer ${
                      selectedId === s.id
                        ? 'bg-accent/15 text-accent font-medium'
                        : 'text-text-secondary hover:bg-bg-hover'
                    }`}
                    onClick={() => selectSpec(s)}
                  >
                    <span className="truncate">{s.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(s.id);
                      }}
                      className="text-text-muted hover:text-danger"
                      title="Delete spec"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
                {specs.length === 0 && (
                  <div className="text-[11px] text-text-muted">No saved specs yet.</div>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-3">
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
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
                          ? 'bg-bg-hover text-text-primary font-medium'
                          : 'text-text-secondary hover:bg-bg-hover/60'
                      }`}
                    >
                      <span className="w-11 shrink-0 font-mono text-[10px] font-bold text-accent">
                        {ep.method}
                      </span>
                      <span className="truncate font-mono text-[11px]">{ep.path}</span>
                    </button>
                  ))}
                </div>
              </div>

              {validation && validation.schemas.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    $ref Schemas ({validation.schemas.length})
                  </div>
                  <div className="space-y-1">
                    {validation.schemas.map((sc) => (
                      <div
                        key={sc.name}
                        className="rounded border border-border-subtle bg-bg-surface px-2 py-1 font-mono text-[11px] text-text-secondary"
                      >
                        #/components/schemas/{sc.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {validation && validation.issues.length > 0 && (
                <div>
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-danger">
                    Validation Issues
                  </div>
                  <div className="space-y-1">
                    {validation.issues.map((iss, i) => (
                      <div
                        key={i}
                        className="rounded border border-danger/30 bg-danger/10 p-1.5 text-[11px] text-danger"
                      >
                        <div className="font-mono text-[10px]">{iss.path}</div>
                        <div>{iss.message}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Col 2: YAML/JSON Code Editor */}
          <div className="col-span-5 flex min-h-0 flex-col border-r border-border-subtle">
            <div className="flex items-center gap-2 border-b border-border-subtle bg-bg-panel/30 px-3 py-2">
              <Code2 size={13} className="text-text-muted" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-7 flex-1 rounded border border-border-subtle bg-bg-surface px-2 text-xs text-text-primary"
                placeholder="Spec Name"
              />
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'yaml' | 'json')}
                className="h-7 w-24 rounded border border-border-subtle bg-bg-surface px-2 text-xs text-text-primary"
              >
                <option value="yaml">YAML</option>
                <option value="json">JSON</option>
              </select>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-bg-base p-3 font-mono text-xs leading-5 text-text-primary focus:outline-none"
              aria-label="OpenAPI Specification Editor"
            />
          </div>

          {/* Col 3: Live Scalar-Style Reference Preview + Try It Out */}
          <div className="col-span-4 flex min-h-0 flex-col overflow-y-auto bg-bg-surface p-4 space-y-4">
            {validation ? (
              <>
                <div className="border-b border-border-subtle pb-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-text-primary">{validation.title}</h3>
                    <Badge tone="neutral">v{validation.version}</Badge>
                  </div>
                  {validation.servers.length > 0 && (
                    <div className="mt-1.5 font-mono text-[11px] text-text-muted">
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
                          <code className="text-xs font-semibold text-text-primary">
                            {activeEndpoint.path}
                          </code>
                        </div>
                        <div className="mt-1 text-xs text-text-secondary">
                          {activeEndpoint.summary}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void handleTryItOut()}
                        disabled={trying}
                      >
                        <Play size={12} /> {trying ? 'Running…' : 'Try It Out'}
                      </Button>
                    </div>

                    {activeEndpoint.parameters.length > 0 && (
                      <div className="rounded-lg border border-border-subtle p-2.5">
                        <div className="mb-1.5 text-[11px] font-semibold text-text-muted">
                          Parameters
                        </div>
                        <div className="space-y-1">
                          {activeEndpoint.parameters.map((p, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between text-xs font-mono"
                            >
                              <span className="text-text-primary">
                                {p.name} <span className="text-text-muted">({p.in})</span>
                              </span>
                              <span className="text-[11px] text-accent">
                                {p.type ?? 'string'}
                                {p.required ? ' *' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeEndpoint.requestBodySchema !== undefined && (
                      <div className="rounded-lg border border-border-subtle p-2.5">
                        <div className="mb-1 text-[11px] font-semibold text-text-muted">
                          Request Body Schema
                        </div>
                        <pre className="max-h-36 overflow-auto font-mono text-[11px] text-text-secondary">
                          {JSON.stringify(activeEndpoint.requestBodySchema, null, 2)}
                        </pre>
                      </div>
                    )}

                    {activeEndpoint.responses.length > 0 && (
                      <div className="rounded-lg border border-border-subtle p-2.5 space-y-2">
                        <div className="text-[11px] font-semibold text-text-muted">Responses</div>
                        {activeEndpoint.responses.map((r) => (
                          <div key={r.status} className="space-y-1">
                            <div className="flex items-center gap-2 text-xs">
                              <Badge tone={r.status.startsWith('2') ? 'success' : 'neutral'}>
                                {r.status}
                              </Badge>
                              <span className="text-text-secondary">{r.description}</span>
                            </div>
                            {r.schema !== undefined && (
                              <pre className="max-h-32 overflow-auto rounded bg-bg-base p-2 font-mono text-[10px] text-text-secondary">
                                {JSON.stringify(r.schema, null, 2)}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {tryOutput && (
                      <div className="rounded-lg border border-accent/30 bg-bg-base p-2.5">
                        <div className="mb-1 text-[11px] font-semibold text-accent">
                          Live Try It Out Response
                        </div>
                        <pre className="max-h-48 overflow-auto font-mono text-[11px] text-text-primary whitespace-pre-wrap">
                          {tryOutput}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-text-muted">
                    Add paths to your OpenAPI document to preview endpoints.
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-text-muted">Parsing specification…</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
