import type { AuthConfig, ExecuteRequestPayload, RunResult } from '../contracts/index.js';
let paired: { url: string; token: string } | null = null;
export function unpairLocalAgent() { paired = null; }
export function isLocalAgentPaired() { return Boolean(paired); }
export async function pairLocalAgent(value: string, token: string) {
  token = token.trim();
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password || url.search || url.hash || url.pathname !== '/' || token.length < 32) throw new Error('Use a loopback agent address and the pairing token from its terminal.');
  const response = await fetch(url.origin + '/health', { headers: { 'X-SilkKite-Agent-Token': token }, signal: AbortSignal.timeout(5000), cache: 'no-store' }).catch(() => {
    throw new Error('Cannot reach the local agent. Start it on your computer, allow this site in LOCAL_AGENT_ALLOWED_ORIGINS, and allow browser local-network access if prompted.');
  });
  if (!response.ok || (await response.json() as { version?: number }).version !== 1) throw new Error('Pairing failed. Check the agent token and allowed site origin.');
  paired = { url: url.origin, token };
}
export async function executeLocalAgent(payload: ExecuteRequestPayload & { collectionAuth?: AuthConfig; workspaceAuth?: AuthConfig }, signal: AbortSignal) {
  if (!paired) throw new Error('Pair your local agent in Connection details before sending.');
  const response = await fetch(paired.url + '/execute', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-SilkKite-Agent-Token': paired.token }, body: JSON.stringify(payload), signal });
  if (!response.ok) throw new Error(response.status === 401 ? 'The agent pairing expired. Pair again with its current token.' : 'Local agent request failed. Check the agent, allowed targets, and browser local-network permission.');
  const result = await response.json() as RunResult;
  if (!result || !['completed', 'failed', 'cancelled'].includes(result.status) || typeof result.runId !== 'string') throw new Error('The local agent returned an invalid response.');
  return result;
}
