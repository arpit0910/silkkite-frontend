import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequestDefinitionSchema, type VariableEntry } from '../contracts/index.js';
import { inspectRequestPreflight } from './preflight.js';
import { saveRecoveryDraft, listRecoveryDrafts, removeRecoveryDraft, recoveryOwnerFromToken } from './draft-recovery.js';
import { buildCiWorkflow } from './ci-workflow.js';
import { rememberOAuthSession, freshOAuthAuth, clearOAuthSessions } from './oauth-session.js';
import { postpeckerApi } from './client.js';
import { pairLocalAgent, executeLocalAgent, unpairLocalAgent } from './local-agent.js';

const request = RequestDefinitionSchema.parse({ id: 'req', workspaceId: 'ws', collectionId: 'col', name: 'Example', urlTemplate: 'http://localhost:3000/{{path}}?access_token=raw-secret' });
const variable = (key: string, value: string, secret = false) => ({ id: key, key, value, enabled: true, isSecret: secret }) as VariableEntry;
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); clearOAuthSessions(); unpairLocalAgent(); });

describe('developer workflow safeguards', () => {
  it('explains local execution, missing variables and masks nested secrets', () => {
    const result = inspectRequestPreflight(request, { environment: [variable('path', '{{secret}}'), variable('secret', 'private-data', true)], collection: [], global: [] }, 'backend-runner');
    expect(JSON.stringify(result)).not.toContain('raw-secret'); expect(JSON.stringify(result)).not.toContain('private-data');
    expect(result.issues.some(issue => issue.code === 'localhost-backend')).toBe(true);
    const missing = inspectRequestPreflight(request, { environment: [], collection: [], global: [] }, 'local-agent');
    expect(missing.issues.some(issue => issue.code === 'missing-variable')).toBe(true);
    const unsafe = inspectRequestPreflight({ ...request, urlTemplate: 'file:///etc/passwd' }, { environment: [], collection: [], global: [] }, 'local-agent');
    expect(unsafe.issues.some(issue => issue.level === 'error')).toBe(true);
  });
  it('keeps account-scoped recovery drafts and reports failed writes without destroying older copies', () => {
    const values = new Map<string, string>(); const storage = { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => { values.set(key, value); } };
    vi.stubGlobal('localStorage', storage);
    expect(saveRecoveryDraft('alice', request)).toBe(true); expect(listRecoveryDrafts('bob')).toEqual([]);
    expect(listRecoveryDrafts('alice')[0]?.request.id).toBe('req');
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded'); });
    expect(saveRecoveryDraft('alice', { ...request, id: 'new' })).toBe(false); expect(listRecoveryDrafts('alice')).toHaveLength(1);
    vi.restoreAllMocks(); removeRecoveryDraft('alice', 'req'); expect(listRecoveryDrafts('alice')).toEqual([]);
    expect(recoveryOwnerFromToken(`e30.${btoa(JSON.stringify({ userId: 'alice' }))}.sig`)).toBe('alice'); expect(recoveryOwnerFromToken('broken')).toBeNull();
  });
  it('generates an executable image-based CI workflow without embedding credentials or allowing path injection', () => {
    const yaml = buildCiWorkflow('collection.json'); expect(yaml).toContain('vars.SILKKITE_RUNNER_IMAGE'); expect(yaml).toContain('secrets.SILKKITE_ENVIRONMENT_JSON');
    expect(yaml).toContain('node dist/cli-run.js run'); expect(yaml).toContain('if: always()'); expect(yaml).toContain('/workspace:ro');
    for (const path of ['../secret.json', '/tmp/file', '$(touch owned)', 'collection.json\nrun: evil']) expect(() => buildCiWorkflow(path)).toThrow();
  });
  it('refreshes expiring OAuth tokens once across concurrent requests and clears credentials at session end', async () => {
    const auth = { type: 'oauth2' as const, grantType: 'authorization_code_pkce' as const, accessToken: 'old', tokenUrl: 'https://auth.example.com/token', authorizationUrl: '', clientId: 'client', scope: '', headerPrefix: 'Bearer' };
    rememberOAuthSession(auth, { accessToken: 'old', refreshToken: 'private-refresh', expiresAt: new Date(0).toISOString() });
    const refresh = vi.spyOn(postpeckerApi, 'oauth2Refresh').mockResolvedValue({ accessToken: 'new', expiresAt: new Date(Date.now() + 60_000).toISOString() });
    const results = await Promise.all([freshOAuthAuth(auth), freshOAuthAuth(auth)]); expect(refresh).toHaveBeenCalledTimes(1); expect(results[0]).toMatchObject({ accessToken: 'new' });
    clearOAuthSessions(); expect(await freshOAuthAuth(auth)).toBe(auth);
  });
  it('pairs only with a loopback agent and never forwards the platform session token', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"version":1}'));
    await expect(pairLocalAgent('https://external.example.com', 'x'.repeat(32))).rejects.toThrow();
    await pairLocalAgent('http://127.0.0.1:4318', 'x'.repeat(32)); expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/health'), expect.objectContaining({ headers: { 'X-SilkKite-Agent-Token': 'x'.repeat(32) } }));
    unpairLocalAgent(); await expect(executeLocalAgent({ request, environmentVariables: [], collectionVariables: [], globalVariables: [], iterationData: {}, executionMode: 'local-agent' }, new AbortController().signal)).rejects.toThrow('Pair');
  });
});
