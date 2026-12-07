import type { AuthConfig } from '../contracts/index.js';
import { postpeckerApi } from './client.js';
type OAuth = Extract<AuthConfig, { type: 'oauth2' }>;
type Token = { accessToken: string; refreshToken?: string; expiresAt?: string };
const sessions = new Map<string, { token: Token; clientSecret?: string; pending?: Promise<string> }>();
const key = (auth: OAuth) => JSON.stringify([auth.tokenUrl, auth.clientId, auth.scope, auth.grantType]);
export function rememberOAuthSession(auth: OAuth, token: Token, clientSecret?: string) { sessions.set(key(auth), { token, clientSecret }); }
export function clearOAuthSessions() { sessions.clear(); }
export function hasManagedOAuthSession(auth?: AuthConfig): boolean {
  return auth ? auth.type === 'oauth2' && sessions.has(key(auth)) : sessions.size > 0;
}
export function oauthSessionStatus(auth: OAuth) { const value = sessions.get(key(auth)); return value ? value.token.expiresAt ? `Token expires ${new Date(value.token.expiresAt).toLocaleString()}. Refresh is managed for this browser session.` : 'Token available for this browser session; expiry was not supplied by the provider.' : 'Get a token to enable automatic expiry checks and refresh for this browser session.'; }
export async function freshOAuthAuth(auth: AuthConfig, signal?: AbortSignal): Promise<AuthConfig> {
  if (auth.type !== 'oauth2') return auth;
  const state = sessions.get(key(auth)); if (!state) return auth;
  if (!state.token.expiresAt || Date.parse(state.token.expiresAt) > Date.now() + 30_000) return { ...auth, accessToken: state.token.accessToken };
  if (!state.pending) state.pending = (async () => {
    let response: Token;
    if (state.token.refreshToken) response = await postpeckerApi.oauth2Refresh({ tokenUrl: auth.tokenUrl, clientId: auth.clientId, clientSecret: state.clientSecret, refreshToken: state.token.refreshToken, scope: auth.scope });
    else if (auth.grantType === 'client_credentials' && state.clientSecret) response = await postpeckerApi.oauth2ClientCredentials({ tokenUrl: auth.tokenUrl, clientId: auth.clientId, clientSecret: state.clientSecret, scope: auth.scope });
    else throw new Error('OAuth credentials expired. Open Auth and get a new token. No request was sent to the target API.');
    state.token = { ...response, refreshToken: response.refreshToken || state.token.refreshToken }; return state.token.accessToken;
  })().finally(() => { state.pending = undefined; });
  const token = await state.pending;
  if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError');
  return { ...auth, accessToken: token };
}
