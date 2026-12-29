import { ManagedVault } from './ManagedVault.js';
import { LocalAgentPairing } from './LocalAgentPairing.js';
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import type { AuthConfig, Workspace } from '../contracts/index.js';
import { Button } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

interface WorkspaceModalProps {
  workspaces: Workspace[];
}

export function WorkspaceModal({ workspaces }: WorkspaceModalProps) {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, workspaceModalOpen, setWorkspaceModalOpen } = useAppStore();
  const workspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  const [name, setName] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'team' | 'organisation'>('team');
  const [defaultAuth, setDefaultAuth] = useState<AuthConfig>({ type: 'none' });
  const [vaultProvider, setVaultProvider] = useState<
    'hashicorp-kv2' | 'aws-secrets-manager' | 'azure-key-vault' | 'gcp-secret-manager' | 'custom-json'
  >('hashicorp-kv2');
  const [vaultUrl, setVaultUrl] = useState('');
  const [vaultToken, setVaultToken] = useState('');
  const [vaultRegion, setVaultRegion] = useState('us-east-1');
  const [vaultSecretName, setVaultSecretName] = useState('');
  const [vaultVaultName, setVaultVaultName] = useState('');
  const [vaultProjectId, setVaultProjectId] = useState('');
  const [vaultAccessKeyId, setVaultAccessKeyId] = useState('');
  const [vaultSecretAccessKey, setVaultSecretAccessKey] = useState('');
  const [vaultReferences, setVaultReferences] = useState(false), [vaultTargetOrigins, setVaultTargetOrigins] = useState('');
  useEffect(() => { setVaultToken(''); setVaultSecretAccessKey(''); setVaultAccessKeyId(''); setKeyPem(''); setCertPem(''); }, [workspaceModalOpen, activeWorkspaceId]);
  const [vaultNote, setVaultNote] = useState<string | null>(null);
  const [certs, setCerts] = useState<Array<{ id: string; hostPattern: string; enabled: boolean }>>([]);
  const [certHost, setCertHost] = useState('');
  const [certPem, setCertPem] = useState('');
  const [keyPem, setKeyPem] = useState('');
  const [certsLoading, setCertsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace || !workspaceModalOpen) return;
    setName(workspace.name);
    setVisibility(workspace.visibility);
    setDefaultAuth(workspace.defaultAuth ?? { type: 'none' });
    setError(null);
    let current = true;
    setCerts([]); setCertsLoading(true);
    void postpeckerApi.listCertificates(workspace.id).then(r => { if (current) setCerts(r.items); }).catch(err => { if (current) setError(err instanceof Error ? err.message : 'Could not load certificates. Reopen settings to retry.'); }).finally(() => { if (current) setCertsLoading(false); });
    return () => { current = false; };
  }, [workspace, workspaceModalOpen]);

  const settingsAction = useMutation({ mutationFn: (action: () => Promise<void>) => action(), onMutate: () => setError(null), onError: (err) => setError(err instanceof Error ? err.message : 'The settings action failed. Try again.') });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!workspace) return;
      return postpeckerApi.updateWorkspace(workspace.id, {
        name: name.trim() || workspace.name,
        visibility,
        defaultAuth,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      setWorkspaceModalOpen(false);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Failed to update workspace');
    },
  });

  if (!workspaceModalOpen || !workspace) return null;

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setWorkspaceModalOpen(false); } }}
      aria-label="Workspace settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">Workspace Settings</h2>
            <p className="text-[11px] text-[var(--pp-text-muted)]">
              Name, visibility, and fallback authorization for requests without collection/folder auth
            </p>
          </div>
          <button
            type="button"
            aria-label="Close workspace settings"
            onClick={() => setWorkspaceModalOpen(false)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4 text-xs">
          <label className="block space-y-1">
            <span className="font-medium text-[var(--pp-text-muted)]">Workspace Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-[var(--pp-text-muted)]">Visibility</span>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'private' | 'team' | 'organisation')}
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
            >
              <option value="private">Private</option>
              <option value="team">Team</option>
              <option value="organisation">Organisation</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-[var(--pp-text-muted)]">Workspace Default Auth</span>
            <select
              value={defaultAuth.type}
              onChange={(e) => {
                const t = e.target.value as AuthConfig['type'];
                if (t === 'none') setDefaultAuth({ type: 'none' });
                else if (t === 'bearer') setDefaultAuth({ type: 'bearer', token: '', prefix: 'Bearer' });
                else if (t === 'basic') setDefaultAuth({ type: 'basic', username: '', password: '' });
                else if (t === 'apikey') setDefaultAuth({ type: 'apikey', key: 'X-API-Key', value: '', in: 'header' });
              }}
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
            >
              <option value="none">No Auth</option>
              <option value="bearer">Bearer Token</option>
              <option value="basic">Basic Auth</option>
              <option value="apikey">API Key</option>
            </select>
          </label>

          {defaultAuth.type === 'bearer' ? (
            <input
              type="password"
              placeholder="Bearer token"
              value={defaultAuth.token}
              onChange={(e) => setDefaultAuth({ ...defaultAuth, token: e.target.value })}
              className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
            />
          ) : null}

          {defaultAuth.type === 'basic' ? (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Username"
                value={defaultAuth.username}
                onChange={(e) => setDefaultAuth({ ...defaultAuth, username: e.target.value })}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
              />
              <input
                type="password"
                placeholder="Password"
                value={defaultAuth.password}
                onChange={(e) => setDefaultAuth({ ...defaultAuth, password: e.target.value })}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
              />
            </div>
          ) : null}

          {defaultAuth.type === 'apikey' ? (
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Key"
                value={defaultAuth.key}
                onChange={(e) => setDefaultAuth({ ...defaultAuth, key: e.target.value })}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
              />
              <input
                type="password"
                placeholder="Value"
                value={defaultAuth.value}
                onChange={(e) => setDefaultAuth({ ...defaultAuth, value: e.target.value })}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[var(--pp-text)]"
              />
              <select
                value={defaultAuth.in}
                onChange={(e) => setDefaultAuth({ ...defaultAuth, in: e.target.value as 'header' | 'query' })}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1.5 text-[var(--pp-text)]"
              >
                <option value="header">Header</option>
                <option value="query">Query Param</option>
              </select>
            </div>
          ) : null}

          <ManagedVault key={`${activeWorkspaceId}`} workspaceId={activeWorkspaceId} />
          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="font-semibold text-[var(--pp-text)]">External Secret Vault Sync</div>
            <div className="grid gap-2 md:grid-cols-3">
              <select
                value={vaultProvider}
                onChange={(e) =>
                  setVaultProvider(
                    e.target.value as
                      | 'hashicorp-kv2'
                      | 'aws-secrets-manager'
                      | 'azure-key-vault'
                      | 'gcp-secret-manager'
                      | 'custom-json',
                  )
                }
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              >
                <option value="hashicorp-kv2">HashiCorp Vault KV v2</option>
                <option value="aws-secrets-manager">AWS Secrets Manager</option>
                <option value="azure-key-vault">Azure Key Vault</option>
                <option value="gcp-secret-manager">GCP Secret Manager</option>
                <option value="custom-json">Custom JSON Endpoint</option>
              </select>
              {(vaultProvider === 'hashicorp-kv2' || vaultProvider === 'custom-json') && (
                <input
                  type="url"
                  placeholder="https://vault.internal/v1/secret/data/app"
                  value={vaultUrl}
                  onChange={(e) => setVaultUrl(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)] md:col-span-2"
                />
              )}
              {vaultProvider === 'aws-secrets-manager' && (
                <>
                  <input
                    type="text"
                    placeholder="Region (e.g. us-east-1)"
                    value={vaultRegion}
                    onChange={(e) => setVaultRegion(e.target.value)}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Secret Name / ARN"
                    value={vaultSecretName}
                    onChange={(e) => setVaultSecretName(e.target.value)}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                  />
                </>
              )}
              {vaultProvider === 'azure-key-vault' && (
                <>
                  <input
                    type="text"
                    placeholder="Key Vault Name"
                    value={vaultVaultName}
                    onChange={(e) => setVaultVaultName(e.target.value)}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Secret Name"
                    value={vaultSecretName}
                    onChange={(e) => setVaultSecretName(e.target.value)}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                  />
                </>
              )}
              {vaultProvider === 'gcp-secret-manager' && (
                <>
                  <input
                    type="text"
                    placeholder="GCP Project ID"
                    value={vaultProjectId}
                    onChange={(e) => setVaultProjectId(e.target.value)}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Secret Name"
                    value={vaultSecretName}
                    onChange={(e) => setVaultSecretName(e.target.value)}
                    className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
                  />
                </>
              )}
            </div>
            {vaultProvider === 'aws-secrets-manager' && (
              <div className="grid gap-2 md:grid-cols-2">
                <input
                  type="text"
                  placeholder="AWS Access Key ID"
                  value={vaultAccessKeyId}
                  onChange={(e) => setVaultAccessKeyId(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]"
                />
                <input
                  type="password"
                  placeholder="AWS Secret Access Key"
                  value={vaultSecretAccessKey}
                  onChange={(e) => setVaultSecretAccessKey(e.target.value)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="password"
                placeholder={vaultProvider === 'aws-secrets-manager' ? 'AWS Session Token (optional)' : 'Vault / Bearer Token'}
                value={vaultToken}
                onChange={(e) => setVaultToken(e.target.value)}
                className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!workspace}
                onClick={async () => {
                  if (!workspace) return;
                  try {
                    setError(null);
                    setVaultNote(null);
                    const res = await postpeckerApi.syncExternalVault(workspace.id, {
                      provider: vaultProvider,
                      storeAsReferences: vaultReferences, targetOrigins: vaultTargetOrigins.split(',').map(value => value.trim()).filter(Boolean),
                      url: vaultUrl.trim() || undefined,
                      token: vaultToken.trim() || undefined,
                      region: vaultRegion.trim() || undefined,
                      secretName: vaultSecretName.trim() || undefined,
                      vaultName: vaultVaultName.trim() || undefined,
                      projectId: vaultProjectId.trim() || undefined,
                      accessKeyId: vaultAccessKeyId.trim() || undefined,
                      secretAccessKey: vaultSecretAccessKey.trim() || undefined,
                      sessionToken: vaultToken.trim() || undefined,
                    });
                    queryClient.invalidateQueries({ queryKey: ['environments', workspace.id] });
                    queryClient.invalidateQueries({ queryKey: ['managed-vault'] });
                    setVaultToken(''); setVaultSecretAccessKey(''); setVaultAccessKeyId('');
                    setVaultNote(`Synced ${res.syncedKeys.length} secret(s) via ${res.provider}: ${res.syncedKeys.join(', ') || 'none'}`);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Vault sync failed');
                  }
                }}
              >
                Sync Vault Secrets
              </Button>
            </div>
            <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={vaultReferences} onChange={event => setVaultReferences(event.target.checked)} />Store imported values as encrypted team runtime references</label>
            {vaultReferences ? <label className="block space-y-1 text-xs"><span>Allowed API origins (comma separated)</span><input aria-label="External vault target origins" placeholder="https://api.example.com" value={vaultTargetOrigins} onChange={event => setVaultTargetOrigins(event.target.value)} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2" /></label> : <p className="text-xs text-[var(--pp-text-muted)]">Standard sync stores values in the environment. Enable runtime references to keep values in the encrypted managed vault instead.</p>}
            {vaultNote ? <p className="m-0 text-[11px] text-[var(--pp-success)]">{vaultNote}</p> : null}
          </div>

          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="font-semibold text-[var(--pp-text)]">Per-Domain mTLS Client Certificates</div>
            <div className="grid gap-2 md:grid-cols-2">
              <input
                type="text"
                placeholder="Host pattern (e.g. api.internal.com or *.corp.local)"
                value={certHost}
                onChange={(e) => setCertHost(e.target.value)}
                className="md:col-span-2 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
              />
              <textarea
                rows={2}
                placeholder="Client Certificate (PEM)"
                value={certPem}
                onChange={(e) => setCertPem(e.target.value)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[10px] text-[var(--pp-text)]"
              />
              <textarea
                rows={2}
                placeholder="Private Key (PEM)"
                value={keyPem}
                onChange={(e) => setKeyPem(e.target.value)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[10px] text-[var(--pp-text)]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--pp-text-muted)]">{certs.length} certificate(s) configured</span>
              <Button
                size="sm"
                variant="secondary"
                disabled={!workspace || !certHost.trim() || settingsAction.isPending || certsLoading}
                onClick={() => settingsAction.mutate(async () => {
                  if (!workspace) return;
                  await postpeckerApi.createCertificate({
                    workspaceId: workspace.id,
                    hostPattern: certHost.trim(),
                    certPem: certPem.trim() || undefined,
                    keyPem: keyPem.trim() || undefined,
                  });
                  setCertHost('');
                  setCertPem('');
                  setKeyPem('');
                  const r = await postpeckerApi.listCertificates(workspace.id);
                  setCerts(r.items);
                })}
              >
                Add mTLS Certificate
              </Button>
            </div>
            {certsLoading ? <p role="status">Loading certificates…</p> : null}
            {certs.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[11px]">
                <span className="font-mono text-[var(--pp-text)]">{c.hostPattern}</span>
                <button
                  type="button"
                  disabled={settingsAction.isPending}
                  onClick={() => settingsAction.mutate(async () => {
                    if (!workspace) return;
                    await postpeckerApi.deleteCertificate(c.id, workspace.id);
                    setCerts((prev) => prev.filter((item) => item.id !== c.id));
                  })}
                  className="text-[var(--pp-danger)] hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <section className="space-y-2 border-t border-[var(--pp-border)] pt-3" aria-label="Local API access">
            <h3 className="font-semibold text-[var(--pp-text)]">Local API access</h3>
            <LocalAgentPairing />
            <Button size="sm" onClick={() => { useAppStore.getState().setExecutionMode('local-agent'); setWorkspaceModalOpen(false); }}>Use local agent in request editor</Button>
          </section>

          {error ? (
            <div role="alert" className="rounded border border-[var(--pp-danger)]/40 bg-[var(--pp-danger-bg)] px-3 py-1.5 text-[var(--pp-danger)]">
              {error}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--pp-border)] px-4 py-3">
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              try {
                const backup = await postpeckerApi.exportWorkspaceBackup(workspace.id);
                const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `silkkite-backup-${workspace.id}-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to export backup');
              }
            }}
          >
            Export Full Backup (JSON)
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setWorkspaceModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? 'Saving…' : 'Save Workspace'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
