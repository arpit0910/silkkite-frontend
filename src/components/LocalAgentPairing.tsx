import { useState } from 'react';
import { isLocalAgentPaired, pairLocalAgent, unpairLocalAgent } from '../api/local-agent.js';
import { Button } from '../ui/index.js';
export function LocalAgentPairing() {
  const [url, setUrl] = useState('http://127.0.0.1:4318'), [token, setToken] = useState(''), [paired, setPaired] = useState(isLocalAgentPaired()), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  return <div className="space-y-2 border-t border-[var(--pp-border)] py-3 text-sm">
    {!paired ? <>
    <p className="text-[var(--pp-text-muted)]">In the backend folder on your computer, run <code>npm run agent:dev</code>. Copy the address and pairing token printed in its terminal. Keep the agent running while you test.</p>
    <p className="text-[var(--pp-text-muted)]">Set <code>LOCAL_AGENT_ALLOWED_ORIGINS</code> to include <code>{typeof window === 'undefined' ? 'this site’s origin' : window.location.origin}</code>. The default target hosts are localhost, 127.0.0.1 and ::1. For local HTTPS, trust the development certificate and use a hostname covered by it.</p>
    </> : null}
    {paired ? <div role="status" className="flex flex-wrap items-center gap-2">Local agent paired for this session. <Button size="sm" onClick={() => { unpairLocalAgent(); setPaired(false); setMessage(''); }}>Disconnect agent</Button></div> : <div className="flex flex-wrap items-end gap-3"><label className="grid min-w-0 flex-1 gap-1">Agent address<input className="w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-[var(--pp-text)]" value={url} onChange={event => setUrl(event.target.value)} /></label><label className="grid min-w-0 flex-1 gap-1">Pairing token<input type="password" autoComplete="off" className="w-full rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-[var(--pp-text)]" value={token} onChange={event => setToken(event.target.value)} /></label><Button size="sm" disabled={busy || !token.trim() || !url.trim()} onClick={async event => { const details = event.currentTarget.closest('details'); setBusy(true); setMessage(''); try { await pairLocalAgent(url, token); setToken(''); setPaired(true); if (details) details.open = false; } catch (error) { setMessage(error instanceof Error ? error.message : 'Pairing failed.'); } finally { setBusy(false); } }}>{busy ? 'Pairing…' : 'Pair agent'}</Button></div>}
    {message ? <p role="alert" className="text-[var(--pp-danger)]">{message}</p> : null}
  </div>;
}
