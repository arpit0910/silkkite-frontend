import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import type { Role } from '../contracts/index.js';
import type { EmailAction } from '../api/email-action.js';
import { Button } from '../ui/index.js';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

export function AuthModal({ emailAction, onEmailActionConsumed }: { emailAction?: EmailAction | null; onEmailActionConsumed?: () => void }) {
  const queryClient = useQueryClient();
  const { authModalOpen, authModalMode, setAuthModalOpen, setAuthToken } = useAppStore();
  const [mode, setMode] = useState<'login' | 'register' | 'sso' | 'dev' | 'forgot' | 'reset' | 'verify'>(authModalMode);
  const [ssoToken, setSsoToken] = useState('');
  const [samlOrgId, setSamlOrgId] = useState('org-default');
  const [samlResponseInput, setSamlResponseInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setShowPassword(false);
      setError(null);
      setNotice(null);
    }
  }, [authModalOpen, authModalMode]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetFromLink, setResetFromLink] = useState(false);
  const [generatedResetToken, setGeneratedResetToken] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [organisationId, setOrganisationId] = useState('org-default');
  const [role, setRole] = useState<Role>('OWNER');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState('');
  useEffect(() => {
    if (!emailAction || emailAction.kind === 'invite' || !authModalOpen) return;
    setMode(emailAction.kind === 'reset' ? 'reset' : 'verify');
    if (emailAction.kind === 'reset') { setResetToken(emailAction.token); setResetFromLink(true); }
    else setVerificationToken(emailAction.token);
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setNotice(null);
    onEmailActionConsumed?.();
  }, [emailAction, authModalOpen, onEmailActionConsumed]);

  const authSuccess = (accessToken: string) => {
    setError(null);
    setAuthToken(accessToken);
    setAuthModalOpen(false);
    queryClient.invalidateQueries();
  };

  const loginMutation = useMutation({
    mutationFn: () => postpeckerApi.login({ email, password }),
    onSuccess: (res) => authSuccess(res.accessToken),
    onError: (err) => setError(err instanceof Error ? err.message : 'Sign in failed'),
  });

  const registerMutation = useMutation({
    mutationFn: () =>
      postpeckerApi.register({
        email,
        password,
        displayName: displayName.trim() || undefined,
        teamName: teamName.trim() || undefined,
      }),
    onSuccess: (res) => {
      setAuthToken(res.accessToken);
      queryClient.invalidateQueries();
      setPassword('');
      setVerificationToken('');
      setMode('verify');
      setNotice(res.verificationEmailSent
        ? 'Account created. Check your inbox for your verification link.'
        : 'Account created. The verification email could not be sent yet. You can request another link below.');
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Sign up failed'),
  });

  const devLoginMutation = useMutation({
    mutationFn: () =>
      postpeckerApi.devLogin({
        email: email || 'editor@postpecker.local',
        organisationId,
        role,
      }),
    onSuccess: (res) => authSuccess(res.accessToken),
    onError: (err) => setError(err instanceof Error ? err.message : 'Dev login failed'),
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: () => postpeckerApi.forgotPassword(email.trim()),
    onSuccess: (res) => {
      setError(null);
      setNotice(res.message);
      setGeneratedResetToken(res.resetToken ?? null);
      if (res.resetToken) {
        setResetToken(res.resetToken);
      }
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to request password reset'),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => postpeckerApi.resetPassword({ token: resetToken.trim(), newPassword: password }),
    onSuccess: (res) => {
      setError(null);
      setNotice(res.message);
      setPassword('');
      setConfirmPassword('');
      setResetToken('');
      setResetFromLink(false);
      setGeneratedResetToken(null);
      setMode('login');
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Password reset failed'),
  });

  const verifyEmailMutation = useMutation({
    mutationFn: () => postpeckerApi.verifyEmail(verificationToken),
    onSuccess: (res) => {
      setVerificationToken('');
      setMode('login');
      setNotice(res.message);
      setError(null);
    },
    onError: (err) => {
      setVerificationToken('');
      setError(err instanceof Error ? err.message : 'Verification failed. Request a new link.');
    },
  });
  const resendVerificationMutation = useMutation({
    mutationFn: () => postpeckerApi.resendVerification(email.trim()),
    onSuccess: (res) => setNotice(res.message),
    onError: (err) => setError(err instanceof Error ? err.message : 'Could not request verification. Please try again.'),
  });

  if (!authModalOpen) return null;

  const isPending =
    loginMutation.isPending ||
    registerMutation.isPending ||
    devLoginMutation.isPending ||
    forgotPasswordMutation.isPending ||
    resetPasswordMutation.isPending || verifyEmailMutation.isPending || resendVerificationMutation.isPending;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in or create account"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto space-y-4 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">SilkKite Account</h2>
          <Button size="sm" variant="ghost" onClick={() => setAuthModalOpen(false)}>
            Close
          </Button>
        </div>

        {mode === 'forgot' || mode === 'reset' || mode === 'verify' ? (
          <div className="flex items-center justify-between border-b border-[var(--pp-border)] pb-2 text-xs">
            <span className="font-semibold text-[var(--pp-text)]">
              {mode === 'forgot' ? 'Forgot Password' : mode === 'verify' ? 'Verify Email' : 'Reset Password'}
            </span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMode('login');
              }}
              className="text-[var(--pp-accent)] hover:underline"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--pp-border)] text-xs">
            {([
              ['login', 'Sign In'],
              ['register', 'Sign Up'],
              ['sso', 'OIDC / SSO'],
              ['dev', 'Dev Quick Login'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setMode(key);
                }}
                className={`py-1.5 ${mode === key
                  ? 'border-b-2 border-[var(--pp-accent)] font-semibold text-[var(--pp-text)]'
                  : 'text-[var(--pp-text-muted)]'
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3 text-xs">
          {mode === 'register' ? (
            <>
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Full Name</span>
                <input
                  type="text"
                  placeholder="Alex Rivera"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Team Name (optional)</span>
                <input
                  type="text"
                  placeholder="Acme API Team"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
              </label>
            </>
          ) : null}

          {mode !== 'reset' && !(mode === 'verify' && verificationToken) ? (
            <label className="block space-y-1">
              <span className="text-[var(--pp-text-muted)]">Email</span>
              <input
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
              />
            </label>
          ) : null}

          {mode === 'verify' ? (
            <p className="m-0 text-xs leading-relaxed text-[var(--pp-text-muted)]">
              {verificationToken ? 'Confirm this email address for your SilkKite account.' : 'Verify that this email belongs to you. Open the link in your inbox, or request a new one below. Links expire after 24 hours. Wait one minute between requests.'}
            </p>
          ) : mode === 'forgot' ? (
            <div className="space-y-2">
              <p className="m-0 text-[11px] text-[var(--pp-text-muted)]">
                Enter your account email. We’ll send a password reset link that expires in 15 minutes.
              </p>
              {generatedResetToken ? (
                <div className="space-y-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                  <div>Reset token generated:</div>
                  <code className="block break-all rounded bg-[var(--pp-bg)] px-2 py-1 font-mono text-[var(--pp-text)]">
                    {generatedResetToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      setResetToken(generatedResetToken);
                      setError(null);
                      setNotice(null);
                      setMode('reset');
                    }}
                    className="font-semibold text-[var(--pp-accent)] hover:underline"
                  >
                    Continue to Reset Password →
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setMode('reset');
                  }}
                  className="text-[11px] text-[var(--pp-accent)] hover:underline"
                >
                  Already have a reset token?
                </button>
              )}
            </div>
          ) : mode === 'reset' ? (
            <>
              {!resetFromLink ? <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Reset Token</span>
                <input
                  type="text"
                  placeholder="Paste your reset token"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--pp-text)]"
                />
              </label> : <p className="text-[var(--pp-text-muted)]">Choose a new password for your account.</p>}
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">New Password</span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] py-1.5 pl-2.5 pr-9 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Confirm New Password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
              </label>
            </>
          ) : mode === 'sso' ? (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">OIDC / SSO Bearer Token</span>
                <textarea
                  rows={2}
                  placeholder="Paste OIDC ID/Access JWT from your identity provider"
                  value={ssoToken}
                  onChange={(e) => setSsoToken(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
                />
              </label>
              <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                <div className="font-semibold text-[var(--pp-text)]">SAML 2.0 Enterprise SSO</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Organisation ID (e.g. org-default)"
                    value={samlOrgId}
                    onChange={(e) => setSamlOrgId(e.target.value)}
                    className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-xs text-[var(--pp-text)]"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const info = await postpeckerApi.lookupSamlOrg(samlOrgId.trim() || 'org-default');
                      if (info.samlEnabled && info.idpSsoUrl) {
                        window.open(info.idpSsoUrl, '_blank');
                      } else {
                        setNotice(info.samlEnabled ? `SAML enabled (ACS: ${info.acsUrl})` : 'SAML 2.0 is not enabled for this organisation');
                      }
                    }}
                  >
                    Launch IdP SSO
                  </Button>
                </div>
                <textarea
                  rows={2}
                  placeholder="Or paste Base64 SAMLResponse assertion"
                  value={samlResponseInput}
                  onChange={(e) => setSamlResponseInput(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 font-mono text-[11px] text-[var(--pp-text)]"
                />
                {samlResponseInput.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={async () => {
                      try {
                        setError(null);
                        const res = await postpeckerApi.loginSamlAcs(samlOrgId.trim() || 'org-default', samlResponseInput.trim());
                        authSuccess(res.token);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'SAML SSO login failed');
                      }
                    }}
                  >
                    Verify SAMLResponse & Sign In
                  </Button>
                ) : null}
              </div>
            </div>
          ) : mode !== 'dev' ? (
            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[var(--pp-text-muted)]">Password</span>
                {mode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setGeneratedResetToken(null);
                      setMode('forgot');
                    }}
                    className="text-[11px] text-[var(--pp-accent)] hover:underline"
                  >
                    Forgot password?
                  </button>
                ) : null}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] py-1.5 pl-2.5 pr-9 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </label>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Organisation ID</span>
                <input
                  type="text"
                  value={organisationId}
                  onChange={(e) => setOrganisationId(e.target.value)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--pp-text-muted)]">Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                >
                  <option value="OWNER">OWNER</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="EDITOR">EDITOR</option>
                  <option value="TESTER">TESTER</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
              </label>
            </>
          )}
        </div>

        {notice ? (
          <div role="status" className="rounded bg-emerald-500/15 p-2 text-xs text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rounded bg-rose-500/15 p-2 text-xs text-rose-700 dark:text-rose-400">
            {error}
          </div>
        ) : null}

        {mode === 'login' ? <button type="button" onClick={() => { setMode('verify'); setNotice(null); setError(null); }} className="text-xs text-[var(--pp-accent)] hover:underline">Resend verification email</button> : null}
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setAuthToken(null);
              setAuthModalOpen(false);
              queryClient.invalidateQueries();
            }}
          >
            Sign Out / Local Mode
          </Button>
          <Button
            variant="primary"
            disabled={isPending}
            onClick={() => {
              setError(null);
              setNotice(null);
              if (mode === 'login') loginMutation.mutate();
              else if (mode === 'register') registerMutation.mutate();
              else if (mode === 'verify') {
                if (verificationToken) verifyEmailMutation.mutate();
                else if (email.trim()) resendVerificationMutation.mutate();
                else setError('Enter your account email to request a verification link.');
              }
              else if (mode === 'forgot') {
                if (!email.trim()) {
                  setError('Please enter your account email.');
                  return;
                }
                forgotPasswordMutation.mutate();
              } else if (mode === 'reset') {
                if (!resetToken.trim()) {
                  setError('Please enter your reset token.');
                  return;
                }
                if (password.length < 6) {
                  setError('New password must be at least 6 characters.');
                  return;
                }
                if (password !== confirmPassword) {
                  setError('Passwords do not match.');
                  return;
                }
                resetPasswordMutation.mutate();
              } else if (mode === 'sso') {
                if (!ssoToken.trim()) {
                  setError('Please paste an OIDC token.');
                  return;
                }
                authSuccess(ssoToken.trim());
              } else devLoginMutation.mutate();
            }}
          >
            {isPending
              ? 'Please wait…'
              : mode === 'verify'
                ? verificationToken ? 'Verify Email' : 'Resend Verification Email'
                : mode === 'register'
                ? 'Create Account'
                : mode === 'forgot'
                  ? 'Send Reset Link'
                  : mode === 'reset'
                    ? 'Reset Password'
                    : mode === 'sso'
                      ? 'Sign In with OIDC'
                      : mode === 'login'
                        ? 'Sign In'
                        : 'Dev Sign In'}
          </Button>
        </div>
      </div>
    </div>
  );
}
