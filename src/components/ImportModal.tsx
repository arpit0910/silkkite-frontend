import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Button } from '../ui/index.js';
import { Upload, Braces, KeyRound, ShieldCheck } from 'lucide-react';
import { getImportReadiness } from './import-readiness.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

type ImportFormat =
  | 'postman-v2.1'
  | 'postman-environment'
  | 'postpecker-native'
  | 'curl'
  | 'openapi-3'
  | 'asyncapi'
  | 'har'
  | 'insomnia'
  | 'bruno';

function detectFormatFromText(text: string, fileName?: string, fallback: ImportFormat = 'postman-v2.1'): ImportFormat {
  if (fileName?.endsWith('.bru')) return 'bruno';
  if (fileName?.endsWith('.har')) return 'har';
  if (fileName?.endsWith('.yaml') || fileName?.endsWith('.yml')) return 'openapi-3';
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.openapi || parsed.swagger) return 'openapi-3';
    if (parsed.asyncapi) return 'asyncapi';
    if (parsed.log) return 'har';
    if (Array.isArray(parsed.resources)) return 'insomnia';
    if (parsed.collection && Array.isArray(parsed.requests)) return 'postpecker-native';
    if (Array.isArray(parsed.values)) return 'postman-environment';
    if (parsed.info || Array.isArray(parsed.item)) return 'postman-v2.1';
  } catch {
    const trimmed = text.trim();
    if (trimmed.toLowerCase().startsWith('curl ')) return 'curl';
    if (/^(openapi|swagger)\s*:/m.test(trimmed)) return 'openapi-3';
    if (/^asyncapi\s*:/m.test(trimmed)) return 'asyncapi';
  }
  return fallback;
}

export function ImportModal() {
  const queryClient = useQueryClient();
  const { importModalOpen, setImportModalOpen, setAuthModalOpen, activeWorkspaceId, sessionToken } = useAppStore();
  const isSignedIn = Boolean(sessionToken);
  const [format, setFormat] = useState<ImportFormat>('postman-v2.1');
  const [content, setContent] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [captureSession, setCaptureSession] = useState<{ id: string; port: number; running: boolean; exchanges: Array<{ id: string; method: string; url: string; statusCode: number }> } | null>(null);
  const [captureNote, setCaptureNote] = useState<string | null>(null);
  const captureRef = useRef<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; const id = captureRef.current; captureRef.current = null; if (id) void postpeckerApi.stopCaptureSession(id).catch(() => {}); }; }, [sessionToken, activeWorkspaceId]);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof postpeckerApi.previewImport>> | null>(
    null,
  );
  const [setupValues, setSetupValues] = useState<Record<string, { value: string; isSecret: boolean }>>({});
  const [error, setError] = useState<string | null>(null);

  const contextMatches = (context?: { workspaceId: string; sessionToken: string | null }) => {
    const current = useAppStore.getState();
    return context?.workspaceId === current.activeWorkspaceId && context.sessionToken === current.sessionToken;
  };
  useEffect(() => { setSetupValues({}); setPreview(null); setContent(''); setError(null); }, [sessionToken, activeWorkspaceId]);

  const previewMutation = useMutation({
    onMutate: () => { setPreview(null); setSetupValues({}); setError(null); return { workspaceId: activeWorkspaceId, sessionToken }; },
    mutationFn: (source?: { format: ImportFormat; content: string }) =>
      postpeckerApi.previewImport({ workspaceId: activeWorkspaceId, format: source?.format ?? format, content: source?.content ?? content }),
    onSuccess: (res, source, context) => {
      if (!contextMatches(context)) return;
      if (source) { setFormat(source.format); setContent(source.content); }
      setError(null);
      setPreview(res);
    },
    onError: (err, _source, context) => { if (contextMatches(context)) setError(err instanceof Error ? err.message : 'Preview failed'); },
  });

  const urlPreviewMutation = useMutation({
    onMutate: () => { setPreview(null); setSetupValues({}); setError(null); return { workspaceId: activeWorkspaceId, sessionToken }; },
    mutationFn: () =>
      postpeckerApi.previewImportFromUrl({
        workspaceId: activeWorkspaceId,
        url: importUrl.trim(),
        format: format === 'curl' || format === 'bruno' ? 'openapi-3' : format,
      }),
    onSuccess: (res, _source, context) => {
      if (!contextMatches(context)) return;
      setError(null);
      setContent(res.fetchedContent);
      setFormat((res.format as ImportFormat) || 'openapi-3');
      setPreview(res);
    },
    onError: (err, _source, context) => { if (contextMatches(context)) setError(err instanceof Error ? err.message : 'URL import failed'); },
  });

  const commitMutation = useMutation({
    onMutate: () => ({ workspaceId: activeWorkspaceId, sessionToken }),
    mutationFn: (vars?: { format: ImportFormat; content: string }) =>
      postpeckerApi.commitImport({
        workspaceId: activeWorkspaceId,
        format: vars?.format ?? format,
        content: vars?.content ?? content,
        setupVariables: preview ? getImportReadiness(preview).variablesToConfigure.flatMap((key) => {
          if (Object.hasOwn(setupValues, key)) return [{ key, ...setupValues[key]! }];
          return /token|secret|password|credential|api.?key/i.test(key) ? [{ key, value: '', isSecret: true }] : [];
        }) : [],
      }),
    onSuccess: async (result, _source, context) => {
      if (!contextMatches(context)) return;
      if (result.environmentId) useAppStore.getState().setActiveEnvironmentId(result.environmentId);
      setError(null);
      setPreview(null);
      setContent('');
      setSetupValues({});
      setShowPaste(false);
      setImportModalOpen(false);
      useAppStore.getState().setSidebarTab('collections');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspace-tree'] }),
        queryClient.invalidateQueries({ queryKey: ['environments'] }),
      ]);
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ['workspace-tree'] }),
        queryClient.refetchQueries({ queryKey: ['environments'] }),
      ]);
    },
    onError: (err, _source, context) => { if (contextMatches(context)) setError(err instanceof Error ? err.message : 'Import failed'); },
  });

  const captureAction = useMutation({ onMutate: () => setError(null), mutationFn: (task: () => Promise<void>) => task(), onError: error => { if (mounted.current) setError(error instanceof Error ? error.message : 'Capture failed. Check the backend and try again.'); } });

  const busy = previewMutation.isPending || urlPreviewMutation.isPending || commitMutation.isPending || captureAction.isPending;
  const readiness = preview ? getImportReadiness(preview) : null;

  if (!importModalOpen) return null;

  const handleFileImport = async (file: File) => {
    try {
      setError(null);
      if (file.size > 20 * 1024 * 1024) throw new Error('Choose an import file smaller than 20 MB. Split larger collections into smaller files.');
      const text = await file.text();
      const detected = detectFormatFromText(text, file.name, format);
      setPreview(null);
      await previewMutation.mutateAsync({ format: detected, content: text });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file');
    }
  };

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setSetupValues({}); setPreview(null); setContent(''); setImportModalOpen(false); } }}
      aria-modal="true"
      aria-label="Import collection or cURL"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto space-y-4 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">Import</h2>
          <Button size="sm" variant="ghost" onClick={() => { setSetupValues({}); setPreview(null); setContent(''); setImportModalOpen(false); }}>
            Close
          </Button>
        </div>

        {!isSignedIn ? (
          <div className="space-y-3 rounded-lg border border-[var(--pp-warning)]/40 bg-[var(--pp-warning-bg)] p-4 text-center text-xs">
            <p className="text-sm font-medium text-[var(--pp-text)]">
              Sign in required to import collections
            </p>
            <p className="text-[var(--pp-text-muted)]">
              Sign in or create an account so imported collections are linked to your user account and team workspace.
            </p>
            <div className="flex justify-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setImportModalOpen(false);
                  setAuthModalOpen(true, 'login');
                }}
              >
                Sign In
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setImportModalOpen(false);
                  setAuthModalOpen(true, 'register');
                }}
              >
                Sign Up
              </Button>
            </div>
          </div>
        ) : (
          <fieldset disabled={busy} className="min-w-0 space-y-4 border-0 p-0">
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file && !busy) void handleFileImport(file);
          }}
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--pp-border)] bg-[var(--pp-bg)] p-8 text-center hover:border-[var(--pp-accent)]"
        >
          <Upload className="h-7 w-7 text-[var(--pp-text-muted)]" />
          <div className="text-sm font-medium text-[var(--pp-text)]">
            {previewMutation.isPending ? 'Reviewing collection…' : 'Drop a file here, or click to browse'}
          </div>
          <div className="text-xs text-[var(--pp-text-muted)]">
            Supports Postman v2.1, Environments, OpenAPI 3.x / Swagger 2.0 (JSON &amp; YAML), HAR, Insomnia, Bruno (.bru), and SilkKite JSON
          </div>
          <input
            type="file"
            accept=".json,.yaml,.yml,.har,.bru,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && !busy) void handleFileImport(file);
              e.target.value = '';
            }}
          />
        </label>

        <div className="flex items-center gap-2">
          <input
            type="url"
            aria-label="Import from URL"
            placeholder="https://petstore3.swagger.io/api/v3/openapi.json"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={!importUrl.trim() || urlPreviewMutation.isPending}
            onClick={() => urlPreviewMutation.mutate()}
          >
            {urlPreviewMutation.isPending ? 'Fetching…' : 'Fetch URL'}
          </Button>

        </div>

        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setShowPaste((s) => !s)}
            className="text-[var(--pp-accent)] hover:underline"
          >
            {showPaste ? 'Hide raw text / cURL paste' : 'Or paste cURL / raw text instead'}
          </button>
        </div>

        {showPaste ? (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs text-[var(--pp-text-muted)]">
              Format
              <select
                value={format}
                onChange={(e) => {
                  setFormat(e.target.value as ImportFormat);
                  setPreview(null);
                  setSetupValues({});
                }}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
              >
                <option value="postman-v2.1">Postman Collection v2.1 JSON</option>
                <option value="postman-environment">Postman Environment JSON</option>
                <option value="postpecker-native">SilkKite Native JSON</option>
                <option value="openapi-3">OpenAPI 3.x / Swagger 2.0 (JSON or YAML)</option>
                <option value="asyncapi">AsyncAPI 2.x / 3.x (JSON or YAML)</option>
                <option value="har">HAR 1.2 JSON</option>
                <option value="insomnia">Insomnia v4 JSON</option>
                <option value="bruno">Bruno (.bru)</option>
                <option value="curl">cURL Command (Safe Parser)</option>
              </select>
            </label>

            <textarea
              rows={5}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setPreview(null);
              }}
              placeholder={
                format === 'curl'
                  ? 'curl -X POST https://api.example.com/items -H "Content-Type: application/json" -d \'{"name":"test"}\''
                  : 'Paste cURL or JSON here...'
              }
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 font-mono text-xs text-[var(--pp-text)]"
            />

            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={!content.trim() || previewMutation.isPending}
                onClick={() => previewMutation.mutate(undefined)}
              >
                {previewMutation.isPending ? 'Reviewing…' : 'Review import'}
              </Button>

            </div>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rounded bg-[var(--pp-danger-bg)] p-2 text-xs text-[var(--pp-danger)]">
            {error}
          </div>
        ) : null}

        {preview ? (
          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">{preview.format}</Badge>
              <span>Requests: {preview.requests.length}</span>
              <span>Folders: {preview.folders.length}</span>
              {preview.quarantinedScriptCount > 0 ? (
                <Badge tone="warning">
                  {preview.quarantinedScriptCount} script(s) quarantined
                </Badge>
              ) : null}
            </div>
            {readiness && <div className="space-y-4 py-3 text-sm" aria-label="Import readiness review">
              <h3 className="font-semibold">Before your first run</h3>
              <div className="flex gap-3"><Braces size={19} className="shrink-0 text-[var(--pp-accent)]" aria-hidden="true" /><div><strong>{readiness.variablesToConfigure.length ? `${readiness.variablesToConfigure.length} variable(s) to configure` : 'No unfilled template variables found in this import'}</strong>
                {readiness.variablesToConfigure.length > 0 && <><div className="mt-3 space-y-3">{readiness.variablesToConfigure.map((key) => { const variable = Object.hasOwn(setupValues, key) ? setupValues[key]! : { value: '', isSecret: /token|secret|password|credential|api.?key/i.test(key) }; return <div key={key} className="space-y-1"><label className="block"><code className="break-all text-xs">{'{{'}{key}{'}}'}</code><input aria-label={`Value for ${key}`} autoComplete="off" type={variable.isSecret ? 'password' : 'text'} value={variable.value} onChange={(event) => setSetupValues((values) => ({ ...values, [key]: { ...variable, value: event.target.value } }))} className="mt-1 block w-full min-w-0 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 text-sm" /></label><label className="flex min-h-8 items-center gap-2 text-xs"><input type="checkbox" checked={variable.isSecret} onChange={(event) => setSetupValues((values) => ({ ...values, [key]: { ...variable, isSecret: event.target.checked } }))} />Treat {key} as secret</label></div>; })}</div><p className="mt-2 text-xs text-[var(--pp-text-muted)]">Values are saved with the imported collection or environment. Leave a value blank to configure it later. Existing workspace values or scripts may also supply it.</p></>}</div></div>
              <div className="flex gap-3"><KeyRound size={19} className="shrink-0 text-[var(--pp-accent)]" aria-hidden="true" /><p>{readiness.authenticatedRequests ? `${readiness.authenticatedRequests} request(s) use authentication. Select your test environment and verify credentials before running.` : 'No explicit authentication scheme found. Check whether your API needs credentials in headers or scripts.'}</p></div>
              {preview.quarantinedScriptCount > 0 && <div className="flex gap-3"><ShieldCheck size={19} className="shrink-0 text-[var(--pp-accent)]" aria-hidden="true" /><p>Imported scripts stay quarantined. Review and approve scripts you trust before running them.</p></div>}
              <p className="text-xs text-[var(--pp-text-muted)]">This review inspects the import. It does not call your API or verify credentials.</p>
            </div>}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pp-border)] pt-3"><p className="text-xs text-[var(--pp-text-muted)]">Migration review: {preview.requests.length} requests · {preview.warnings.length} warnings · {preview.quarantinedScriptCount} scripts require approval.</p><Button size="sm" variant="ghost" onClick={() => { const report = { format: preview.format, requestCount: preview.requests.length, folderCount: preview.folders.length, quarantinedScriptCount: preview.quarantinedScriptCount, unsupportedFeatures: preview.unsupportedFeatures, warnings: preview.warnings }; const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = 'silkkite-migration-report.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Download migration report</Button></div>
            {preview.unsupportedFeatures.length > 0 ? (
              <div className="text-[var(--pp-text-muted)]">
                Unsupported constructs: {preview.unsupportedFeatures.join(', ')}
              </div>
            ) : null}
            {preview.warnings.length > 0 ? (
              <ul className="m-0 list-disc pl-5 text-[var(--pp-text-muted)]">
                {preview.warnings.map((w, i) => (
                  <li key={i}>{w.message}</li>
                ))}
              </ul>
            ) : null}
            <div className="flex justify-end pt-2"><Button variant="primary" disabled={busy} onClick={() => commitMutation.mutate(undefined)}>{commitMutation.isPending ? 'Importing…' : 'Import into workspace'}</Button></div>
          </div>
        ) : null}

        <div className="space-y-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--pp-text)]">HTTP Traffic Capture Proxy</div>
              <div className="text-[11px] text-[var(--pp-text-muted)]">
                Record HTTP traffic on the backend machine using a native HTTP client. Its loopback address belongs to that machine. Requests are limited to 64 KB and responses to 10 MB; sessions expire after 30 minutes. Keep the window open while recording.
              </div>
            </div>
            <div className="flex gap-1.5">
              {!captureSession?.running ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => captureAction.mutate(async () => {
                    const s = await postpeckerApi.startCaptureSession(activeWorkspaceId, 0);
                    if (!mounted.current) { await postpeckerApi.stopCaptureSession(s.id); return; }
                    captureRef.current = s.id; setCaptureSession({ ...s, exchanges: [] });
                    setCaptureNote(`Backend capture proxy: http://127.0.0.1:${s.port}. Closing this window stops recording.`);
                  })}
                >
                  Start Proxy
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => captureAction.mutate(async () => {
                      const list = await postpeckerApi.listCaptureSessions(activeWorkspaceId);
                      const found = list.items.find((i) => i.id === captureSession.id);
                      if (found) setCaptureSession(found);
                    })}
                  >
                    Refresh ({captureSession.exchanges.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => captureAction.mutate(async () => {
                      await postpeckerApi.stopCaptureSession(captureSession.id); captureRef.current = null;
                      const list = await postpeckerApi.listCaptureSessions(activeWorkspaceId);
                      const found = list.items.find((i) => i.id === captureSession.id);
                      if (found) setCaptureSession(found);
                    })}
                  >
                    Stop
                  </Button>
                </>
              )}
              {captureSession && captureSession.exchanges.length > 0 ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => captureAction.mutate(async () => {
                    const res = await postpeckerApi.importCaptureSession(captureSession.id);
                    queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                    setCaptureNote(`Imported ${res.importedCount} request(s) into "${res.collection.name}".`);
                  })}
                >
                  Import ({captureSession.exchanges.length})
                </Button>
              ) : null}
            </div>
          </div>
          {captureNote ? <div className="font-mono text-[11px] text-[var(--pp-success)]">{captureNote}</div> : null}
        </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
