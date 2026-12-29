import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Key, LogOut, Plus, ShieldCheck, Trash2, User, X } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { Badge, Button } from '../ui/index.js';
import { useAppStore } from '../store/useAppStore.js';

interface ProfileModalProps {
  user?: {
    userId: string;
    email: string;
    displayName: string;
    organisationId: string;
    role: string;
  };
  organisation?: { id: string; name: string } | null;
}

export function ProfileModal({ user, organisation }: ProfileModalProps) {
  const queryClient = useQueryClient();
  const { profileModalOpen, setProfileModalOpen, setAuthModalOpen, setAuthToken, sessionToken } = useAppStore();
  const [tokenName, setTokenName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('90');
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  useEffect(() => { if (!profileModalOpen) setCreatedToken(null); setCopied(false); }, [profileModalOpen]);
  useEffect(() => { setCreatedToken(null); setTokenName(''); setCopied(false); setCopyError(''); }, [sessionToken]);

  const tokensQuery = useQuery({
    queryKey: ['personal-access-tokens', sessionToken],
    queryFn: () => postpeckerApi.listPersonalAccessTokens(),
    enabled: profileModalOpen,
  });

  const createMutation = useMutation({
    onMutate: () => ({ token: sessionToken }),
    mutationFn: () =>
      postpeckerApi.createPersonalAccessToken({
        name: tokenName.trim() || 'CI / CLI Token',
        expiresInDays: expiresInDays === 'never' ? null : Number(expiresInDays) || 90,
      }),
    onSuccess: (res, _input, context) => {
      if (useAppStore.getState().sessionToken !== context?.token || !useAppStore.getState().profileModalOpen) return;
      setCreatedToken(res.token);
      setTokenName('');
      setCopied(false);
      queryClient.invalidateQueries({ queryKey: ['personal-access-tokens'] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.revokePersonalAccessToken(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personal-access-tokens'] });
    },
  });

  if (!profileModalOpen) return null;

  const activeTokens = (tokensQuery.data?.items ?? []).filter((t) => !t.revokedAt);

  return (
    <div
      role="dialog" aria-modal="true"
      onClick={(event) => { if (event.target === event.currentTarget) { setProfileModalOpen(false); } }}
      aria-label="User profile"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[var(--pp-accent)]" />
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">User Profile &amp; Access Tokens</h2>
          </div>
          <button
            type="button"
            aria-label="Close user profile"
            onClick={() => setProfileModalOpen(false)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          <div className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div>
              <div className="text-sm font-semibold text-[var(--pp-text)]">
                {user?.displayName || user?.email || 'Signed-in User'}
              </div>
              <div className="text-[var(--pp-text-muted)]">{user?.email}</div>
            </div>
            {user?.role ? <Badge tone="neutral">{user.role}</Badge> : null}
          </div>

          <div className="grid grid-cols-2 gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div>
              <div className="text-[11px] uppercase text-[var(--pp-text-muted)]">User ID</div>
              <div className="truncate font-mono text-[var(--pp-text)]">{user?.userId ?? '—'}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase text-[var(--pp-text-muted)]">Team / Org</div>
              <div className="truncate text-[var(--pp-text)]">
                {organisation?.name ?? user?.organisationId ?? '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded border border-[var(--pp-success)]/30 bg-[var(--pp-success-bg)] px-3 py-2 text-[11px] text-[var(--pp-success)]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Single-device session protection is active: signing in elsewhere automatically signs out older sessions.</span>
          </div>

          <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--pp-text)]">
              <Key className="h-3.5 w-3.5 text-[var(--pp-accent)]" />
              <span>Personal Access Tokens (CLI / CI/CD)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
                placeholder="Token name (e.g. GitHub Actions)"
                className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] text-xs text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] focus:border-[var(--pp-accent)] focus:outline-none"
              />
              <select
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                aria-label="Token expiration"
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
              >
                <option value="7">7 days</option>
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="365">1 year</option>
                <option value="never">No expiry</option>
              </select>
              <Button
                size="sm"
                variant="primary"
                disabled={createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                <Plus className="h-3 w-3" /> {createMutation.isPending ? 'Generating…' : 'Generate'}
              </Button>
            </div>

            {createMutation.isError || revokeMutation.isError ? <p role="alert" className="text-xs text-[var(--pp-danger)]">{createMutation.error?.message || revokeMutation.error?.message} Try again once the connection is restored.</p> : null}
            {copyError ? <p role="alert" className="text-xs text-[var(--pp-danger)]">{copyError}</p> : null}
            {tokensQuery.isPending ? <p role="status" className="text-xs text-[var(--pp-text-muted)]">Loading personal tokens…</p> : tokensQuery.isError ? <p role="alert" className="text-xs text-[var(--pp-danger)]">Could not load tokens. <button type="button" className="underline" onClick={() => void tokensQuery.refetch()}>Retry tokens</button></p> : null}

            {createdToken ? (
              <div className="space-y-1 rounded border border-[var(--pp-warning)]/40 bg-[var(--pp-warning-bg)] p-2 text-[11px]">
                <div className="font-semibold text-[var(--pp-warning)]">
                  Copy this token now — it will not be shown again:
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]">
                    {createdToken}
                  </code>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try { await navigator.clipboard.writeText(createdToken); setCopied(true); setCopyError(''); } catch { setCopied(false); setCopyError('Could not copy. Select the token and copy it manually.'); }
                    }}
                  >
                    <Copy className="h-3 w-3" /> {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="space-y-1">
              {tokensQuery.isSuccess && activeTokens.length === 0 ? (
                <div className="text-[11px] text-[var(--pp-text-muted)]">No active personal access tokens.</div>
              ) : (
                activeTokens.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--pp-text)]">{t.name}</div>
                      <div className="font-mono text-[11px] text-[var(--pp-text-muted)]">
                        {t.tokenPrefix}… · {t.expiresAt ? `Expires ${new Date(t.expiresAt).toLocaleDateString()}` : 'No expiry'}
                        {t.lastUsedAt ? ` · Last used ${new Date(t.lastUsedAt).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      title="Revoke token"
                      onClick={() => revokeMutation.mutate(t.id)}
                      className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-danger-bg)] hover:text-[var(--pp-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--pp-border)] px-4 py-3">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setProfileModalOpen(false);
              setAuthModalOpen(true, 'login');
            }}
          >
            Switch Account
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              try {
                await postpeckerApi.logout();
              } catch {
                // ignore logout errors when token already expired
              }
              setAuthToken(null);
              setProfileModalOpen(false);
              queryClient.invalidateQueries();
            }}
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}
