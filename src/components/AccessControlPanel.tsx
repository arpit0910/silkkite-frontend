import { NegativeTestPanel } from './NegativeTestPanel.js';
import { AuthProfileControls, type AccessIdentity } from './AuthProfileControls.js';
import { useEffect, useRef, useState } from 'react';
import { postpeckerApi, type AccessControlReport } from '../api/client.js';
import type { RequestDefinition } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
import { Badge, Button } from '../ui/index.js';

interface Props {
  collectionId: string;
  requests: RequestDefinition[];
  environmentId?: string;
}

export function AccessControlPanel({ collectionId, requests, environmentId }: Props) {
  const eligible = requests.filter((r) => r.protocol === 'http' && r.method.toUpperCase() === 'GET');
  const [requestId, setRequestId] = useState(eligible[0]?.id ?? '');
  const [identities, setIdentities] = useState<AccessIdentity[]>([
    { name: 'Resource owner', token: '', expected: 'allow' },
    { name: 'Another user', token: '', expected: 'deny' },
    { name: 'Guest', token: '', expected: 'deny' },
  ]);
  const [variants, setVariants] = useState<Record<number, { path: string; jsonPath: string; equals: string }>>({});
  const editVariant = (index: number, field: 'path' | 'jsonPath' | 'equals', value: string) => setVariants(current => ({ ...current, [index]: { path: '', jsonPath: '', equals: '', ...current[index], [field]: value } }));
  const [authorized, setAuthorized] = useState(false);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<AccessControlReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const sessionToken = useAppStore((s) => s.sessionToken);
  useEffect(() => {
    setIdentities((rows) => rows.map((row) => ({ ...row, token: '' })));
    setReport(null); setVariants({});
    setAuthorized(false);
    return () => { controllerRef.current?.abort(); };
  }, [sessionToken]);
  useEffect(() => {
    controllerRef.current?.abort();
    setReport(null);
  }, [environmentId]);

  const run = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setRunning(true); setError(null); setReport(null);
    try {
      const result = await postpeckerApi.testAccessControl(collectionId, {
        requestId, environmentId, authorized: true, identities: identities.map((identity, index) => {
          const variant = variants[index]; if (!variant) return identity;
          const pathVariables: unknown = variant.path.trim() ? JSON.parse(variant.path) : undefined;
          if (pathVariables !== undefined && (!pathVariables || Array.isArray(pathVariables) || typeof pathVariables !== 'object' || Object.values(pathVariables).some(value => typeof value !== 'string'))) throw new Error('Path overrides must be a JSON object with string values.');
          let equals: unknown = variant.equals; try { equals = JSON.parse(variant.equals); } catch { /* Unquoted values are strings. */ }
          if (variant.jsonPath && equals !== null && typeof equals === 'object') throw new Error('Ownership assertions compare scalar JSON values.');
          return { ...identity, pathVariables: pathVariables as Record<string, string> | undefined, expectedJson: identity.expected === 'allow' && variant.jsonPath.trim() ? { path: variant.jsonPath.trim(), equals: equals as string | number | boolean | null } : undefined };
        }),
      }, controller.signal);
      if (!controller.signal.aborted) setReport(result);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Security check failed. Try again.');
    } finally {
      if (controllerRef.current === controller) { controllerRef.current = null; setRunning(false); }
    }
  };
  const fieldClass = 'w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100';

  return <section className="space-y-4 text-sm text-[var(--pp-text)]" aria-label="Access-control testing">
    <div className="space-y-1">
      <h3 className="m-0 font-semibold">Who can access this resource?</h3>
      <p className="m-0 text-[var(--pp-text-muted)]">Choose a saved GET request for a specific resource, such as an invoice belonging to the resource owner. Supply test-user bearer tokens and the access you expect.</p>
    </div>
    {eligible.length === 0 ? <p role="status">Save an HTTP GET request in this collection to start testing access.</p> : <>
      <fieldset disabled={running} className="space-y-4">
        <label className="block space-y-1">
          <span>Saved request</span>
          <select className={fieldClass} value={requestId} onChange={(e) => { setRequestId(e.target.value); setReport(null); }}>
            {eligible.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <p className="m-0 text-xs text-[var(--pp-text-muted)]">Bearer-only endpoints. Saved headers, inherited auth, cookies, scripts and client certificates are excluded. Query parameters are preserved; remove credentials from the URL. Use valid test-user tokens: expired tokens can appear as successful denials. Tokens stay in this panel until you close it.</p>
        <AuthProfileControls collectionId={collectionId} identities={identities} onLoad={(rows) => { setIdentities(rows); setReport(null); setAuthorized(false); }} />
        {identities.map((identity, index) => <div key={index} className="grid gap-2 border-b border-[var(--pp-border)] pb-3 sm:grid-cols-[1fr_2fr_1fr]">
          <label className="space-y-1"><span>Identity {index + 1}</span>
            <input className={fieldClass} maxLength={80} value={identity.name} onChange={(e) => {
              setReport(null); setIdentities((rows) => rows.map((row, i) => i === index ? { ...row, name: e.target.value } : row));
            }} />
          </label>
          <div className="space-y-2"><label className="block space-y-1"><span>Bearer token</span>
            <input type="password" autoComplete="off" spellCheck={false} className={fieldClass} maxLength={8192} placeholder="Empty means guest" disabled={Boolean(identity.tokenVariable)} value={identity.token} onChange={(e) => {
              setReport(null); setIdentities((rows) => rows.map((row, i) => i === index ? { ...row, token: e.target.value } : row));
            }} />
          </label><label className="block space-y-1"><span className="text-xs">Or token variable name</span><input className={fieldClass} placeholder="owner_token" maxLength={200} value={identity.tokenVariable ?? ''} onChange={(event) => { setReport(null); setIdentities((rows) => rows.map((row, i) => i === index ? { ...row, token: '', tokenVariable: event.target.value.trim() || undefined } : row)); }} /></label></div>
          <label className="space-y-1"><span>Expected access</span>
            <select className={fieldClass} value={identity.expected} onChange={(e) => {
              setReport(null); setIdentities((rows) => rows.map((row, i) => i === index ? { ...row, expected: e.target.value as 'allow' | 'deny' } : row));
            }}><option value="allow">Allow</option><option value="deny">Deny</option></select>
          </label>
          <div className="grid gap-2 sm:col-span-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs"><span>Path overrides (optional JSON)</span><input aria-label={`Identity ${index + 1} path overrides`} className={fieldClass} placeholder={'{"id":"other-resource","tenantId":"other-tenant"}'} value={variants[index]?.path ?? ''} onChange={event => editVariant(index, 'path', event.target.value)} /></label>
            {identity.expected === 'allow' ? <><label className="space-y-1 text-xs"><span>Expected JSON path</span><input aria-label={`Identity ${index + 1} JSON path`} className={fieldClass} placeholder="data.ownerId" value={variants[index]?.jsonPath ?? ''} onChange={event => editVariant(index, 'jsonPath', event.target.value)} /></label><label className="space-y-1 text-xs"><span>Expected value</span><input aria-label={`Identity ${index + 1} expected JSON value`} className={fieldClass} placeholder="owner-id" value={variants[index]?.equals ?? ''} onChange={event => editVariant(index, 'equals', event.target.value)} /></label></> : null}
          </div>
        </div>)}
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
          <span>I’m authorised to test this target and these accounts. Use a staging environment where possible.</span>
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        {running ? <Button variant="danger" onClick={() => { controllerRef.current?.abort(); setError('Security check cancelled. Run again to get a complete report.'); }}>Cancel security check</Button>
          : <Button variant="primary" disabled={!authorized || !eligible.some((r) => r.id === requestId) || !identities.some((i) => i.expected === 'allow' && (i.token.trim() || i.tokenVariable)) || !identities.some((i) => i.expected === 'deny') || identities.some((i) => !i.name.trim())} onClick={run}>Run access checks</Button>}
        <span role="status" className="text-xs text-[var(--pp-text-muted)]">{running ? 'Checking identities sequentially…' : 'One request per identity. No redirects or retries.'}</span>
      </div>
    </>}
    {error && <p role="alert" className="text-[var(--pp-danger)]">{error}</p>}
    {report && <div aria-live="polite" className="space-y-3">
      <h4 className="m-0 font-semibold">Access-check results</h4>
      <p className="m-0 text-xs text-[var(--pp-text-muted)]">HTTP status and optional ownership-assertion evidence. A 2xx response may contain an application-level error; a passing check does not establish complete security. Review unexpected access using the request editor.</p>
      {report.results.map((result) => <div key={result.identity} className="space-y-1 border-b border-[var(--pp-border)] pb-3">
        <div className="flex flex-wrap items-center gap-2"><strong>{result.identity}</strong>
          <Badge tone={result.outcome === 'passed' ? 'success' : result.outcome === 'failed' ? 'danger' : 'warning'}>{result.outcome}</Badge>
          <span className="text-xs">Expected {result.expected} · HTTP {result.statusCode ?? 'no response'}</span>
        </div>
        <p className="m-0 text-xs">{result.message}</p>
      </div>)}
    </div>}
    {eligible.find(request => request.id === requestId) ? <NegativeTestPanel collectionId={collectionId} workspaceId={eligible.find(request => request.id === requestId)!.workspaceId} requestId={requestId} environmentId={environmentId} /> : null}
  </section>;
}
