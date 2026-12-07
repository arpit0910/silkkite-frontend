import { AdminMfaEnrollment } from './AdminMfaEnrollment.js';
import { AdminOperations } from './AdminOperations.js';
import { useEffect, useState } from 'react';
import { QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { ApiClientError, postpeckerApi, type PlatformOverview } from '../api/client.js';
import { queryClient } from '../api/queryClient.js';
import { useAppStore } from '../store/useAppStore.js';
import { Badge, Button, StatusState } from '../ui/index.js';

const fieldClass = 'w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] px-3 py-2.5 text-base text-[var(--pp-text)] outline-offset-2 focus:outline-2 focus:outline-[var(--pp-focus-ring)]';
const formatDate = (value: string) => new Date(value).toLocaleString();
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Please try again.';

function Pagination({ offset, total, onChange }: { offset: number; total: number; onChange: (offset: number) => void }) {
  return <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--pp-text-muted)]">
    <span>{total === 0 ? '0 results' : `${offset + 1}–${Math.min(offset + 50, total)} of ${total}`}</span>
    <div className="flex gap-2">
      <Button disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - 50))}>Previous</Button>
      <Button disabled={offset + 50 >= total} onClick={() => onChange(offset + 50)}>Next</Button>
    </div>
  </div>;
}

function Overview({ data }: { data: PlatformOverview }) {
  const metrics = [
    ['Registered users', data.users], ['Verified users', data.verifiedUsers], ['New users · 7 days', data.newUsers7d],
    ['Teams', data.teams], ['Workspaces', data.workspaces], ['Collections', data.collections], ['Saved requests', data.requests],
    ['Recorded runs · 24h', data.runs24h], ['Unsuccessful runs · 24h', data.failedRuns24h], ['Crash reports · 24h', data.crashes24h],
  ] as const;
  return <>
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-y border-[var(--pp-border)] py-6 sm:grid-cols-3 lg:grid-cols-5">
      {metrics.map(([label, value]) => <div key={label}><dt className="text-sm text-[var(--pp-text-muted)]">{label}</dt><dd className="m-0 mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString()}</dd></div>)}
    </dl>
    <p className="mt-3 text-sm leading-relaxed text-[var(--pp-text-muted)]">Run statistics count recorded backend executions; browser-only requests are excluded. Unsuccessful runs include execution failures and HTTP 4xx/5xx responses.</p>
  </>;
}

function AdminPortal() {
  const sessionToken = useAppStore(state => state.sessionToken);
  const setAuthToken = useAppStore(state => state.setAuthToken);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tab, setTab] = useState<'users' | 'crashes' | 'health' | 'incidents' | 'audit'>('users');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [userOffset, setUserOffset] = useState(0);
  const [crashOffset, setCrashOffset] = useState(0);
  useEffect(() => {
    const onRevoked = () => setAuthToken(null);
    window.addEventListener('pp:session-revoked', onRevoked);
    return () => window.removeEventListener('pp:session-revoked', onRevoked);
  }, [setAuthToken]);
  const login = useMutation({
    mutationFn: () => postpeckerApi.platformAdminLogin(email.trim(), password, otp.trim() || undefined),
    onSuccess: data => { setPassword(''); setAuthToken(data.accessToken); },
  });
  const logout = useMutation({ mutationFn: () => postpeckerApi.logout(), onSuccess: () => { setAuthToken(null); login.reset(); } });
  const admin = useQuery({ queryKey: ['platform', 'me', sessionToken], queryFn: postpeckerApi.platformAdminMe, enabled: Boolean(sessionToken), retry: false });
  const allowed = Boolean(sessionToken && admin.isSuccess && admin.data.mfaEnabled && admin.data.mfaVerified);
  const overview = useQuery({ queryKey: ['platform', 'overview', sessionToken], queryFn: postpeckerApi.platformOverview, enabled: allowed });
  const users = useQuery({ queryKey: ['platform', 'users', sessionToken, search, userOffset], queryFn: () => postpeckerApi.platformUsers(search, userOffset), enabled: allowed && tab === 'users' });
  const crashes = useQuery({ queryKey: ['platform', 'crashes', sessionToken, crashOffset], queryFn: () => postpeckerApi.platformCrashes(crashOffset), enabled: allowed && tab === 'crashes' });
  const forbidden = admin.error instanceof ApiClientError && admin.error.status === 403;

  return <div className="min-h-screen bg-[var(--pp-bg)] text-[var(--pp-text)]">
    <header className="border-b border-[var(--pp-border)] bg-[var(--pp-surface)]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <a href="/admin" className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-[var(--pp-accent)]" aria-hidden="true" />SilkKite Admin</a>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <a href="/home" className="text-[var(--pp-accent)] underline-offset-4 hover:underline">Open workspace</a>
          {sessionToken ? <Button disabled={logout.isPending} onClick={() => logout.mutate()}>{logout.isPending ? 'Signing out…' : 'Sign out'}</Button> : null}
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
      {logout.isError ? <div role="alert" className="text-sm text-[var(--pp-danger)]">Could not sign out. {errorMessage(logout.error)}</div> : null}
      {!sessionToken ? <section className="mx-auto mt-8 max-w-md space-y-5 rounded-xl bg-[var(--pp-surface)] p-6 sm:mt-16 sm:p-8" aria-labelledby="admin-login-title">
        <div><h1 id="admin-login-title" className="m-0 text-2xl font-semibold">Platform admin sign in</h1><p className="mb-0 mt-3 text-sm leading-relaxed text-[var(--pp-text-muted)]">Use the platform administrator account provisioned by your deployment operator. Team administrator access does not grant access here.</p></div>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (!login.isPending) login.mutate(); }}>
          <label className="block space-y-2"><span className="text-sm font-medium">Email</span><input className={fieldClass} type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label className="block space-y-2"><span className="text-sm font-medium">Password</span><div className="relative"><input className={`${fieldClass} pr-12`} type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /><button className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--pp-text-muted)]" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></label>
          <label className="block space-y-2"><span className="text-sm font-medium">Authenticator or recovery code</span><input className={fieldClass} autoComplete="one-time-code" maxLength={40} value={otp} onChange={event => setOtp(event.target.value)} /><span className="text-xs text-[var(--pp-text-muted)]">Leave blank only when enrolling MFA for the first time.</span></label>
          {login.isError ? <p role="alert" className="text-sm text-[var(--pp-danger)]">{errorMessage(login.error)}</p> : null}
          <Button className="w-full" type="submit" variant="primary" disabled={login.isPending}>{login.isPending ? 'Signing in…' : 'Sign in to admin'}</Button>
        </form>
        <a className="inline-block text-sm text-[var(--pp-accent)] underline-offset-4 hover:underline" href="/home?auth=login">Need to recover your account?</a>
      </section> : admin.isPending ? <StatusState kind="loading" title="Checking administrator access…" /> : admin.isError ? <StatusState kind={forbidden ? 'permission_denied' : 'error'} title={forbidden ? 'Platform access required' : 'Could not verify access'} description={forbidden ? 'This account is not authorised for platform administration. Sign out and use an authorised, seeded account.' : errorMessage(admin.error)} action={<Button onClick={() => void admin.refetch()}>Check again</Button>} /> : !allowed ? admin.data?.mfaEnabled ? <StatusState kind="permission_denied" title="Authenticator verification required" description="Sign out, then sign in with your current authenticator code or an unused recovery code." /> : <AdminMfaEnrollment onComplete={setAuthToken} /> : <>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h1 className="m-0 text-2xl font-semibold">Platform overview</h1><p className="mb-0 mt-2 break-words text-sm text-[var(--pp-text-muted)]">Signed in as {admin.data?.email}. Data covers all teams on this deployment.</p></div>
          <Button onClick={() => void queryClient.invalidateQueries({ queryKey: ['platform'] })} disabled={overview.isFetching || users.isFetching || crashes.isFetching}><RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh data</Button>
        </div>
        {overview.isPending ? <StatusState kind="loading" title="Loading platform statistics…" /> : overview.isError ? <StatusState kind="error" title="Could not load statistics" description={errorMessage(overview.error)} action={<Button onClick={() => void overview.refetch()}>Try again</Button>} /> : overview.data ? <Overview data={overview.data} /> : null}
        <section className="rounded-xl bg-[var(--pp-surface)] p-4 sm:p-6">
          <nav aria-label="Admin sections" className="mb-6 flex flex-wrap gap-5 border-b border-[var(--pp-border)]">
            {(['users', 'crashes', 'incidents', 'health', 'audit'] as const).map(value => <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={`border-b-2 pb-3 text-sm font-medium ${tab === value ? 'border-[var(--pp-accent)] text-[var(--pp-accent)]' : 'border-transparent text-[var(--pp-text-muted)]'}`}>{value === 'users' ? 'Users' : value === 'crashes' ? 'Crash reports' : value === 'health' ? 'Health & backups' : value === 'audit' ? 'Audit history' : 'Incidents'}</button>)}
          </nav>
          {tab === 'incidents' || tab === 'health' || tab === 'audit' ? <AdminOperations key={tab} section={tab} /> : tab === 'users' ? <>
            <h2 className="text-lg font-semibold">Registered users</h2>
            <form className="mb-5 flex flex-col gap-2 sm:flex-row" onSubmit={event => { event.preventDefault(); setSearch(searchInput.trim()); setUserOffset(0); }}>
              <label className="flex-1"><span className="sr-only">Search users by name or email</span><input type="search" className={fieldClass} placeholder="Search by name or email" maxLength={200} value={searchInput} onChange={event => setSearchInput(event.target.value)} /></label><Button type="submit">Search users</Button>
            </form>
            {users.isPending ? <StatusState kind="loading" title="Loading users…" /> : users.isError ? <StatusState kind="error" title="Could not load users" description={errorMessage(users.error)} action={<Button onClick={() => void users.refetch()}>Try again</Button>} /> : users.data?.items.length ? <>
              <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><caption className="sr-only">Registered users across all teams</caption><thead><tr className="border-b border-[var(--pp-border)] text-[var(--pp-text-muted)]">{['User', 'Verification', 'Teams', 'Joined'].map(label => <th key={label} scope="col" className="px-2 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{users.data.items.map(user => <tr key={user.id} className="border-b border-[var(--pp-border)] last:border-0"><td className="max-w-xs break-words px-2 py-4"><p className="m-0 font-medium">{user.displayName}</p><p className="m-0 mt-1 text-[var(--pp-text-muted)]">{user.email}</p></td><td className="px-2 py-4"><Badge tone={user.verifiedAt ? 'success' : 'warning'}>{user.verifiedAt ? 'Verified' : 'Unverified'}</Badge></td><td className="px-2 py-4 tabular-nums">{user.teamCount}</td><td className="px-2 py-4 text-[var(--pp-text-muted)]">{formatDate(user.createdAt)}</td></tr>)}</tbody></table></div>
            </> : <StatusState kind="empty" title={search ? 'No users match your search' : 'No registered users yet'} description={search ? 'Try a different name or email address.' : 'New accounts will appear here after signup.'} />}
            {users.data ? <Pagination offset={userOffset} total={users.data.total} onChange={setUserOffset} /> : null}
          </> : <>
            <h2 className="text-lg font-semibold">Application crash reports</h2>
            <p className="mb-5 max-w-3xl text-sm leading-relaxed text-[var(--pp-text-muted)]">Browser failures and backend HTTP 5xx errors recorded after reporting was enabled. Browser reports are client-submitted diagnostics. Reports retain error types and code locations, excluding raw messages, request bodies, and credentials. Up to 1,000 reports are retained for 30 days; historical crashes and process exits are not included.</p>
            {crashes.isPending ? <StatusState kind="loading" title="Loading crash reports…" /> : crashes.isError ? <StatusState kind="error" title="Could not load crash reports" description={errorMessage(crashes.error)} action={<Button onClick={() => void crashes.refetch()}>Try again</Button>} /> : crashes.data?.items.length ? <ul className="m-0 list-none divide-y divide-[var(--pp-border)] p-0">{crashes.data.items.map(crash => <li key={crash.id} className="py-4"><details><summary className="cursor-pointer space-y-2"><span className="ml-2 font-medium">{crash.errorName}</span><span className="ml-3"><Badge tone={crash.source === 'backend' ? 'danger' : 'warning'}>{crash.source}</Badge></span><p className="mb-0 mt-2 break-words text-sm text-[var(--pp-text-muted)]">{crash.location} · {formatDate(crash.createdAt)}</p></summary><div className="mt-4 space-y-2 text-sm"><p className="break-all text-[var(--pp-text-muted)]">Report {crash.id} · Release {crash.releaseId || 'unknown'}{crash.requestId ? ` · Request ${crash.requestId}` : ''}</p>{crash.frames.length ? <pre className="overflow-auto whitespace-pre-wrap break-words rounded bg-[var(--pp-bg)] p-3 text-xs">{crash.frames.join('\n')}</pre> : <p className="text-[var(--pp-text-muted)]">No stack-frame locations were available.</p>}</div></details></li>)}</ul> : <StatusState kind="empty" title="No crash reports recorded" description="New browser failures and backend errors will appear here when reporting reaches this deployment." />}
            {crashes.data ? <Pagination offset={crashOffset} total={crashes.data.total} onChange={setCrashOffset} /> : null}
          </>}
        </section>
      </>}
    </main>
  </div>;
}

export function PlatformAdmin() {
  return <QueryClientProvider client={queryClient}><AdminPortal /></QueryClientProvider>;
}
