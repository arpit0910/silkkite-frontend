import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { postpeckerApi } from '../api/client.js';
import { Button } from '../ui/index.js';
export function AdminMfaEnrollment({ onComplete }: { onComplete: (token: string) => void }) {
  const [code, setCode] = useState('');
  const setup = useMutation({ mutationFn: postpeckerApi.platformMfaSetup });
  const confirm = useMutation({ mutationFn: () => postpeckerApi.platformMfaConfirm(code) });
  return <section className="mx-auto max-w-xl space-y-4 rounded-xl bg-[var(--pp-surface)] p-6" aria-labelledby="mfa-title">
    <h1 id="mfa-title" className="text-xl font-semibold">Protect your administrator account</h1>
    <p className="text-sm leading-relaxed text-[var(--pp-text-muted)]">Platform data requires multi-factor authentication. Add this account to an authenticator app, confirm a code, and store your recovery codes somewhere safe.</p>
    {!setup.data ? <Button variant="primary" disabled={setup.isPending} onClick={() => setup.mutate()}>{setup.isPending ? 'Preparing…' : 'Set up authenticator'}</Button> : !confirm.data ? <>
      <label className="block text-sm">Authenticator setup key<code className="mt-2 block break-all rounded bg-[var(--pp-bg)] p-3">{setup.data.secret}</code></label>
      <p className="text-sm text-[var(--pp-text-muted)]">Add a time-based account named SilkKite using this key (6 digits, 30-second period). Keep the setup key private.</p>
      <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (!confirm.isPending) confirm.mutate(); }}><label className="flex-1 text-sm">Current authenticator code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={event => setCode(event.target.value)} className="mt-1 block w-full rounded border border-[var(--pp-border)] p-3 text-base" /></label><Button type="submit" disabled={confirm.isPending}>{confirm.isPending ? 'Confirming…' : 'Confirm code'}</Button></form>
    </> : <>
      <h2 className="font-semibold">Save these recovery codes</h2><p className="text-sm text-[var(--pp-text-muted)]">Each code works once in place of your authenticator code. These codes will not be shown again.</p>
      <pre className="overflow-auto rounded bg-[var(--pp-bg)] p-3 text-sm">{confirm.data.recoveryCodes.join('\n')}</pre>
      <Button variant="primary" onClick={() => onComplete(confirm.data!.accessToken)}>I saved the codes · Open admin</Button>
    </>}
    {setup.isError || confirm.isError ? <p role="alert" className="text-sm text-[var(--pp-danger)]">{(setup.error || confirm.error)?.message || 'MFA setup failed. Try again.'}</p> : null}
  </section>;
}
