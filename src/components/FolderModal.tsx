import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import type { AuthConfig, Folder } from '../contracts/index.js';
import { Badge, Button } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

type ScriptBlock = Folder['scripts']['preRequest'];

interface FolderModalProps {
  folders: Folder[];
}

export function FolderModal({ folders }: FolderModalProps) {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, editingFolderId, setEditingFolderId } = useAppStore();
  const folder = folders.find((f) => f.id === editingFolderId) ?? null;

  const [tab, setTab] = useState<'auth' | 'scripts' | 'general'>('auth');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [auth, setAuth] = useState<AuthConfig>({ type: 'inherit' });
  const [preScript, setPreScript] = useState<ScriptBlock>({ code: '', approved: true });
  const [postScript, setPostScript] = useState<ScriptBlock>({ code: '', approved: true });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!folder) return;
    setName(folder.name);
    setDescription(folder.description ?? '');
    setAuth(folder.auth ?? { type: 'inherit' });
    setPreScript(folder.scripts?.preRequest ?? { code: '', approved: true });
    setPostScript(folder.scripts?.postResponse ?? { code: '', approved: true });
    setError(null);
  }, [folder]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!folder) return;
      return postpeckerApi.updateFolder(folder.id, {
        name: name.trim() || folder.name,
        description,
        auth,
        scripts: { preRequest: preScript, postResponse: postScript },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
      setEditingFolderId(null);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Failed to save folder');
    },
  });

  if (!folder) return null;

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setEditingFolderId(null); } }}
      aria-label="Folder settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">{folder.name}</h2>
            <p className="text-[11px] text-[var(--pp-text-muted)]">
              Folder authorization inheritance &amp; pre/post scripts
            </p>
          </div>
          <button
            type="button"
            aria-label="Close folder settings"
            onClick={() => setEditingFolderId(null)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-4 border-b border-[var(--pp-border)] px-4 text-xs">
          {(['auth', 'scripts', 'general'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`py-2 capitalize ${
                tab === t
                  ? 'border-b-2 border-[var(--pp-accent)] font-semibold text-[var(--pp-text)]'
                  : 'text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {tab === 'auth' ? (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Folder Auth</span>
                <select
                  value={auth.type}
                  onChange={(e) => {
                    const t = e.target.value as AuthConfig['type'];
                    if (t === 'inherit') setAuth({ type: 'inherit' });
                    else if (t === 'none') setAuth({ type: 'none' });
                    else if (t === 'bearer') setAuth({ type: 'bearer', token: '', prefix: 'Bearer' });
                    else if (t === 'basic') setAuth({ type: 'basic', username: '', password: '' });
                    else if (t === 'apikey') setAuth({ type: 'apikey', key: 'X-API-Key', value: '', in: 'header' });
                  }}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
                >
                  <option value="inherit">Inherit from collection</option>
                  <option value="none">No Auth</option>
                  <option value="bearer">Bearer Token</option>
                  <option value="basic">Basic Auth</option>
                  <option value="apikey">API Key</option>
                </select>
              </label>

              {auth.type === 'bearer' ? (
                <input
                  type="text"
                  placeholder="Bearer token (supports {{variable}})"
                  value={auth.token}
                  onChange={(e) => setAuth({ ...auth, token: e.target.value })}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                />
              ) : null}

              {auth.type === 'basic' ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Username"
                    value={auth.username}
                    onChange={(e) => setAuth({ ...auth, username: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Password"
                    value={auth.password}
                    onChange={(e) => setAuth({ ...auth, password: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                </div>
              ) : null}

              {auth.type === 'apikey' ? (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Key"
                    value={auth.key}
                    onChange={(e) => setAuth({ ...auth, key: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Value"
                    value={auth.value}
                    onChange={(e) => setAuth({ ...auth, value: e.target.value })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
                  />
                  <select
                    value={auth.in}
                    onChange={(e) => setAuth({ ...auth, in: e.target.value as 'header' | 'query' })}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1.5 text-[var(--pp-text)]"
                  >
                    <option value="header">Header</option>
                    <option value="query">Query Param</option>
                  </select>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'scripts' ? (
            <div className="space-y-3">
              {[
                { label: 'Pre-request Script', value: preScript, setter: setPreScript },
                { label: 'Post-response Script', value: postScript, setter: setPostScript },
              ].map((block) => (
                <div key={block.label} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--pp-text)]">{block.label}</span>
                    <label className="flex items-center gap-1.5 text-[var(--pp-text)]">
                      <input
                        type="checkbox"
                        checked={block.value.approved}
                        onChange={(e) => block.setter({ ...block.value, approved: e.target.checked })}
                      />
                      <Badge tone={block.value.approved ? 'success' : 'warning'}>
                        {block.value.approved ? 'Approved' : 'Quarantined'}
                      </Badge>
                    </label>
                  </div>
                  <textarea
                    rows={4}
                    value={block.value.code}
                    onChange={(e) => block.setter({ ...block.value, code: e.target.value })}
                    className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
                  />
                </div>
              ))}
            </div>
          ) : null}

          {tab === 'general' ? (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Folder Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[var(--pp-text-muted)]">Description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
                />
              </label>
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="rounded border border-[var(--pp-danger)]/40 bg-[var(--pp-danger-bg)] px-3 py-1.5 text-[var(--pp-danger)]">
              {error}
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--pp-border)] px-4 py-3">
          <Button variant="ghost" onClick={() => setEditingFolderId(null)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? 'Saving…' : 'Save Folder'}
          </Button>
        </div>
      </div>
    </div>
  );
}
