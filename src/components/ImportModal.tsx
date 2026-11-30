import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Button } from '../ui/index.js';
import { Upload } from 'lucide-react';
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
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof postpeckerApi.previewImport>> | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const previewMutation = useMutation({
    mutationFn: () =>
      postpeckerApi.previewImport({ workspaceId: activeWorkspaceId, format, content }),
    onSuccess: (res) => {
      setError(null);
      setPreview(res);
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Preview failed'),
  });

  const urlPreviewMutation = useMutation({
    mutationFn: () =>
      postpeckerApi.previewImportFromUrl({
        workspaceId: activeWorkspaceId,
        url: importUrl.trim(),
        format: format === 'curl' || format === 'bruno' ? 'openapi-3' : format,
      }),
    onSuccess: (res) => {
      setError(null);
      setContent(res.fetchedContent);
      setFormat((res.format as ImportFormat) || 'openapi-3');
      setPreview(res);
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'URL import failed'),
  });

  const commitMutation = useMutation({
    mutationFn: (vars?: { format: ImportFormat; content: string }) =>
      postpeckerApi.commitImport({
        workspaceId: activeWorkspaceId,
        format: vars?.format ?? format,
        content: vars?.content ?? content,
      }),
    onSuccess: async () => {
      setError(null);
      setPreview(null);
      setContent('');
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
    onError: (err) => setError(err instanceof Error ? err.message : 'Import failed'),
  });

  if (!importModalOpen) return null;

  const handleFileImport = async (file: File) => {
    try {
      setError(null);
      const text = await file.text();
      const detected = detectFormatFromText(text, file.name, format);
      setFormat(detected);
      await commitMutation.mutateAsync({ format: detected, content: text });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import collection or cURL"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-xl space-y-4 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">Import</h2>
          <Button size="sm" variant="ghost" onClick={() => setImportModalOpen(false)}>
            Close
          </Button>
        </div>

        {!isSignedIn ? (
          <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-center text-xs">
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
          <>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFileImport(file);
          }}
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--pp-border)] bg-[var(--pp-bg)] p-8 text-center hover:border-[var(--pp-accent)]"
        >
          <Upload className="h-7 w-7 text-[var(--pp-text-muted)]" />
          <div className="text-sm font-medium text-[var(--pp-text)]">
            {commitMutation.isPending ? 'Importing collection…' : 'Drop a file here, or click to browse'}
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
              if (file) void handleFileImport(file);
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
          {preview && content ? (
            <Button
              size="sm"
              variant="primary"
              disabled={commitMutation.isPending}
              onClick={() => commitMutation.mutate({ format, content })}
            >
              {commitMutation.isPending ? 'Importing…' : 'Commit'}
            </Button>
          ) : null}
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
                onClick={() => previewMutation.mutate()}
              >
                {previewMutation.isPending ? 'Parsing…' : 'Preview'}
              </Button>
              <Button
                variant="primary"
                disabled={!content.trim() || commitMutation.isPending}
                onClick={() => commitMutation.mutate(undefined)}
              >
                {commitMutation.isPending ? 'Importing…' : 'Import'}
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rounded bg-rose-500/15 p-2 text-xs text-rose-700 dark:text-rose-400">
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
          </div>
        ) : null}

        <div className="space-y-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[var(--pp-text)]">HTTP Traffic Capture Proxy</div>
              <div className="text-[11px] text-[var(--pp-text-muted)]">
                Start a local capture proxy to record live HTTP traffic and import it as a collection.
              </div>
            </div>
            <div className="flex gap-1.5">
              {!captureSession?.running ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    const s = await postpeckerApi.startCaptureSession(activeWorkspaceId, 0);
                    setCaptureSession({ ...s, exchanges: [] });
                    setCaptureNote(`Proxy listening on http://127.0.0.1:${s.port}`);
                  }}
                >
                  Start Proxy
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const list = await postpeckerApi.listCaptureSessions(activeWorkspaceId);
                      const found = list.items.find((i) => i.id === captureSession.id);
                      if (found) setCaptureSession(found);
                    }}
                  >
                    Refresh ({captureSession.exchanges.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await postpeckerApi.stopCaptureSession(captureSession.id);
                      const list = await postpeckerApi.listCaptureSessions(activeWorkspaceId);
                      const found = list.items.find((i) => i.id === captureSession.id);
                      if (found) setCaptureSession(found);
                    }}
                  >
                    Stop
                  </Button>
                </>
              )}
              {captureSession && captureSession.exchanges.length > 0 ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    const res = await postpeckerApi.importCaptureSession(captureSession.id);
                    queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                    setCaptureNote(`Imported ${res.importedCount} request(s) into "${res.collection.name}".`);
                  }}
                >
                  Import ({captureSession.exchanges.length})
                </Button>
              ) : null}
            </div>
          </div>
          {captureNote ? <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{captureNote}</div> : null}
        </div>
          </>
        )}
      </div>
    </div>
  );
}
