import { useState } from 'react';
import { isLocalAgentPaired, pairLocalAgent, unpairLocalAgent } from '../api/local-agent.js';
import { Button } from '../ui/index.js';
export function LocalAgentPairing() {
  const [url, setUrl] = useState('http://127.0.0.1:4318'), [token, setToken] = useState(''), [paired, setPaired] = useState(isLocalAgentPaired()), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  return <div className="space-y-2 border-t border-[var(--pp-border)] py-3 text-sm">
    <p className="text-[var(--pp-text-muted)]">Start the companion with <code>npm run agent</code> in your built backend checkout. Set LOCAL_AGENT_ALLOWED_ORIGINS to this site’s origin. Only explicitly allowed target hosts are accessible. Browser local-network permission may still be required.</p>
    {paired ? <div role="status">Local agent paired for this session. <Button size="sm" onClick={() => { unpairLocalAgent(); setPaired(false); }}>Disconnect agent</Button></div> : <div className="flex flex-wrap gap-2"><label>Agent address<input className="ml-2 rounded border border-[var(--pp-border)] p-2" value={url} onChange={event => setUrl(event.target.value)} /></label><label>Pairing token<input type="password" autoComplete="off" className="ml-2 rounded border border-[var(--pp-border)] p-2" value={token} onChange={event => setToken(event.target.value)} /></label><Button size="sm" disabled={busy} onClick={async () => { setBusy(true); setMessage(''); try { await pairLocalAgent(url, token); setToken(''); setPaired(true); } catch (error) { setMessage(error instanceof Error ? error.message : 'Pairing failed.'); } finally { setBusy(false); } }}>{busy ? 'Pairing…' : 'Pair agent'}</Button></div>}
    {message ? <p role="alert" className="text-[var(--pp-danger)]">{message}</p> : null}
  </div>;
}
