import { useEffect, useState } from 'react';
import { ArrowLeft, Play, Search } from 'lucide-react';
import type { Collection, RequestDefinition } from '../contracts/index.js';
import { Badge, Button, StatusState, methodTone } from '../ui/index.js';
import { executeBrowserDirect } from '../api/client.js';
import { generateCodeSnippet } from './RequestEditor.js';

interface DocsPortalProps {
  token: string;
  onBack: () => void;
}

interface HubMeta {
  branding?: {
    title?: string;
    logoUrl?: string;
    accentColor?: string;
    customCss?: string;
    footerText?: string;
  };
  versions?: Array<{ version: string; label?: string; collectionId: string }>;
  activeVersion?: string;
  hubCollections?: Array<{ id: string; name: string; description?: string; requests: RequestDefinition[] }>;
}

export function DocsPortal({ token, onBack }: DocsPortalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collection, setCollection] = useState<Collection | null>(null);
  const [requests, setRequests] = useState<RequestDefinition[]>([]);
  const [hub, setHub] = useState<HubMeta | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tryUrl, setTryUrl] = useState('');
  const [tryBody, setTryBody] = useState('');
  const [trySending, setTrySending] = useState(false);
  const [tryResult, setTryResult] = useState<{ status: number | null; body: string; ms: number } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';
    const qs = selectedVersion ? `?version=${encodeURIComponent(selectedVersion)}` : '';
    const sharedPath = token.startsWith('domain/') ? `shared/domain/${encodeURIComponent(token.slice(7))}` : `shared/${encodeURIComponent(token)}`;
    fetch(`${apiBase}/${sharedPath}${qs}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Shared docs not found (HTTP ${res.status})`);
        return (await res.json()) as { collection: Collection; requests: RequestDefinition[]; hub?: HubMeta };
      })
      .then((data) => {
        if (!active) return;
        setCollection(data.collection);
        setHub(data.hub ?? null);
        if (data.hub?.activeVersion && !selectedVersion) {
          setSelectedVersion(data.hub.activeVersion);
        }
        const hubAllReqs =
          data.hub?.hubCollections && data.hub.hubCollections.length > 1
            ? data.hub.hubCollections.flatMap((c) => c.requests)
            : (data.requests ?? []);
        setRequests(hubAllReqs);
        const first = hubAllReqs[0] ?? null;
        if (first) {
          setSelectedId(first.id);
          setTryUrl(first.urlTemplate);
          setTryBody(first.body.mode === 'raw' ? first.body.raw : '');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load API documentation');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, selectedVersion]);

  const filteredRequests = requests.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.urlTemplate.toLowerCase().includes(q) ||
      r.method.toLowerCase().includes(q)
    );
  });

  const activeReq = requests.find((r) => r.id === selectedId) ?? filteredRequests[0] ?? null;

  const handleSelectRequest = (r: RequestDefinition) => {
    setSelectedId(r.id);
    setTryUrl(r.urlTemplate);
    setTryBody(r.body.mode === 'raw' ? r.body.raw : '');
    setTryResult(null);
  };

  const handleTryItOut = async () => {
    if (!activeReq) return;
    setTrySending(true);
    try {
      const draft: RequestDefinition = {
        ...activeReq,
        urlTemplate: tryUrl,
        body: activeReq.body.mode === 'raw' ? { ...activeReq.body, raw: tryBody } : activeReq.body,
      };
      const controller = new AbortController();
      const res = await executeBrowserDirect(draft, collection?.variables ?? [], controller.signal);
      setTryResult({
        status: res.statusCode,
        body: res.bodyText ?? res.error?.message ?? '(empty body)',
        ms: Math.round(res.timings.totalMs),
      });
    } catch (err) {
      setTryResult({
        status: null,
        body: err instanceof Error ? err.message : 'Request failed',
        ms: 0,
      });
    } finally {
      setTrySending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[var(--pp-bg)] p-6">
        <StatusState kind="loading" title="Loading API Reference Portal…" />
      </div>
    );
  }

  if (error || !collection) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-[var(--pp-bg)] p-6">
        <StatusState kind="error" title="API Documentation Unavailable" description={error ?? 'Invalid share token'} />
        <Button size="sm" variant="secondary" onClick={onBack}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to SilkKite
        </Button>
      </div>
    );
  }

  const brandTitle = hub?.branding?.title?.trim() || collection.name;
  const brandAccent = hub?.branding?.accentColor?.trim();

  return (
    <div
      className="flex h-dvh flex-col bg-[var(--pp-bg)] text-[var(--pp-text)]"
      style={brandAccent ? ({ '--pp-accent': brandAccent } as React.CSSProperties) : undefined}
    >
      {hub?.branding?.customCss && <style>{hub.branding.customCss}</style>}
      <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 py-2 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
          {hub?.branding?.logoUrl && (
            <img src={hub.branding.logoUrl} alt={brandTitle} className="h-6 w-6 rounded object-contain" />
          )}
          <span className="min-w-0 break-words text-sm font-bold text-[var(--pp-text)]">{brandTitle}</span>
          <span className="hidden sm:inline"><Badge tone="info">API Reference</Badge></span>
          {hub?.versions && hub.versions.length > 0 && (
            <select
              value={selectedVersion || hub.activeVersion || hub.versions[0]?.version}
              onChange={(e) => setSelectedVersion(e.target.value)}
              aria-label="API Documentation Version"
              className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-0.5 text-xs text-[var(--pp-text)]"
            >
              {hub.versions.map((v) => (
                <option key={v.version} value={v.version}>
                  {v.label || v.version}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-3">
          {hub?.branding?.footerText && (
            <span className="hidden text-xs text-[var(--pp-text-muted)] md:inline">
              {hub.branding.footerText}
            </span>
          )}
          <span className="text-xs text-[var(--pp-text-muted)]">{requests.length} endpoints</span>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <aside className="flex max-h-48 w-full shrink-0 flex-col border-b border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 md:max-h-none md:w-72 md:border-b-0 md:border-r">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--pp-text-muted)]" />
            <input
              type="search"
              aria-label="Search endpoints" placeholder="Search endpoints…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] py-1.5 pl-8 pr-2 text-xs text-[var(--pp-text)]"
            />
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto">
            {filteredRequests.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-current={activeReq?.id === r.id ? "true" : undefined}
                onClick={() => handleSelectRequest(r)}
                className={`flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs ${
                  activeReq?.id === r.id
                    ? 'bg-[var(--pp-muted)] font-semibold text-[var(--pp-text)]'
                    : 'text-[var(--pp-text-muted)] hover:bg-[var(--pp-muted)]/50'
                }`}
              >
                <Badge tone={methodTone(r.method)}>{r.method}</Badge>
                <span className="truncate">{r.name}</span>
              </button>
            ))}
          </div>
        </aside>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {!activeReq ? (
            <StatusState kind="empty" title="No endpoints found" description={requests.length ? 'Try clearing your search filter.' : 'This published collection has no endpoints yet.'} />
          ) : (
            <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge tone={methodTone(activeReq.method)}>{activeReq.method}</Badge>
                    <h1 className="m-0 text-lg font-bold text-[var(--pp-text)]">{activeReq.name}</h1>
                  </div>
                  <p className="m-0 break-words font-mono text-xs text-[var(--pp-text-muted)] [overflow-wrap:anywhere]">{activeReq.urlTemplate}</p>
                  {activeReq.documentation ? (
                    <p className="m-0 text-xs leading-relaxed text-[var(--pp-text-muted)]">
                      {activeReq.documentation}
                    </p>
                  ) : null}
                </div>

                {activeReq.headers.filter((h) => h.enabled).length > 0 ? (
                  <div className="space-y-1.5 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 text-xs">
                    <div className="font-semibold text-[var(--pp-text)]">Headers</div>
                    {activeReq.headers
                      .filter((h) => h.enabled)
                      .map((h) => (
                        <div key={h.id} className="flex justify-between font-mono text-xs">
                          <span className="text-[var(--pp-text)]">{h.key}</span>
                          <span className="text-[var(--pp-text-muted)]">{h.value}</span>
                        </div>
                      ))}
                  </div>
                ) : null}

                <div className="space-y-2 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-4 text-xs">
                  <div className="font-semibold text-[var(--pp-text)]">Try It Out</div>
                  <input
                    type="text"
                    aria-label="Request URL" value={tryUrl}
                    onChange={(e) => setTryUrl(e.target.value)}
                    className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--pp-text)]"
                  />
                  {activeReq.body.mode === 'raw' ? (
                    <textarea
                      rows={5}
                      aria-label="Request body" value={tryBody}
                      onChange={(e) => setTryBody(e.target.value)}
                      className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-xs text-[var(--pp-text)]"
                    />
                  ) : null}
                  <Button size="sm" variant="primary" disabled={trySending} onClick={handleTryItOut}>
                    <Play className="h-3.5 w-3.5" /> {trySending ? 'Sending…' : 'Send Live Request'}
                  </Button>
                </div>
              </div>

              <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
                <div className="space-y-2 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-4 text-xs">
                  <div className="font-semibold text-[var(--pp-text)]">cURL Example</div>
                  <pre className="m-0 overflow-x-auto rounded bg-[var(--pp-bg)] p-3 font-mono text-xs text-[var(--pp-text)]">
                    {generateCodeSnippet('curl', activeReq, activeReq.urlTemplate, {
                      colVars: collection.variables,
                    })}
                  </pre>
                </div>

                {tryResult ? (
                  <div className="space-y-2 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--pp-text)]">Live Response</span>
                      <div className="flex items-center gap-2">
                        <Badge tone={tryResult.status && tryResult.status < 400 ? 'success' : 'danger'}>
                          {tryResult.status ?? 'ERROR'}
                        </Badge>
                        <span className="text-[var(--pp-text-muted)]">{tryResult.ms} ms</span>
                      </div>
                    </div>
                    <pre className="m-0 max-h-64 overflow-auto rounded bg-[var(--pp-bg)] p-3 font-mono text-xs text-[var(--pp-text)]">
                      {tryResult.body}
                    </pre>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
