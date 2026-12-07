import { afterEach, describe, expect, it, vi } from 'vitest';
import { postpeckerApi } from './client.js';
import { executeRequestRun, cancelAllRequestRuns } from './runner.js';
import { clearOAuthSessions, rememberOAuthSession } from './oauth-session.js';
import { pairLocalAgent, unpairLocalAgent } from './local-agent.js';
import { RequestDefinitionSchema, type RunResult, type Collection, type Workspace } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
const original = useAppStore.getState();
const auth = { type: 'oauth2' as const, grantType: 'authorization_code_pkce' as const, accessToken: 'old', tokenUrl: 'https://auth.example.com/token', authorizationUrl: '', clientId: 'client', scope: '', headerPrefix: 'Bearer' };
const request = RequestDefinitionSchema.parse({ id: 'r', collectionId: 'c', workspaceId: 'w', name: 'Inherited', urlTemplate: 'https://api.example.com' });
const result = { runId: 'run', status: 'completed', statusCode: 200, headers: [], assertions: [], bodyText: '{}', byteCount: 2, timings: { totalMs: 1 }, startedAt: '', finishedAt: '' } as unknown as RunResult;
afterEach(() => { cancelAllRequestRuns(); clearOAuthSessions(); unpairLocalAgent(); vi.restoreAllMocks(); vi.unstubAllGlobals(); useAppStore.setState(original); });
function setup(source: 'collection' | 'workspace') {
  useAppStore.setState({ sessionToken: 'session', responsesByRequestId: {}, cookies: [] });
  rememberOAuthSession(auth, { accessToken: 'old', refreshToken: 'refresh', expiresAt: new Date(0).toISOString() });
  vi.spyOn(postpeckerApi, 'listWorkspaceTree').mockResolvedValue({ folders: [], requests: [], items: [{ id: 'c', auth: source === 'collection' ? auth : { type: 'inherit' } } as Collection] });
  vi.spyOn(postpeckerApi, 'listWorkspaces').mockResolvedValue({ items: [{ id: 'w', defaultAuth: auth } as Workspace] });
  return vi.spyOn(postpeckerApi, 'oauth2Refresh').mockResolvedValue({ accessToken: 'fresh', expiresAt: new Date(Date.now() + 60_000).toISOString() });
}
describe('inherited managed OAuth', () => {
  it.each(['collection','workspace'] as const)('refreshes %s auth before backend execution', async source => {
    const refresh = setup(source);
    const send = vi.spyOn(postpeckerApi, 'executeViaBackend').mockResolvedValue(result);
    expect(await executeRequestRun({ request, executionMode: 'backend-runner', environmentVariables: [] })).toBe(result);
    expect(refresh).toHaveBeenCalledOnce(); expect(send.mock.calls[0]![0].request.auth).toMatchObject({ type: 'oauth2', accessToken: 'fresh' });
  });
  it.each(['browser-direct','local-agent'] as const)('refreshes inherited auth before %s execution', async executionMode => {
    const refresh = setup('workspace'); const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).endsWith('/health')) return new Response('{"version":1}');
      if (String(url).endsWith('/execute')) { expect(JSON.parse(init!.body as string).request.auth.accessToken).toBe('fresh'); return new Response(JSON.stringify(result)); }
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer fresh'); return new Response('{}');
    });
    if (executionMode === 'local-agent') await pairLocalAgent('http://127.0.0.1:4318', 'a'.repeat(40));
    expect((await executeRequestRun({ request, executionMode, environmentVariables: [] }))?.status).toBe('completed'); expect(refresh).toHaveBeenCalledOnce(); expect(fetch).toHaveBeenCalled();
  });
  it('does not inherit workspace OAuth through an explicit collection none setting', async () => {
    const refresh = setup('collection'); vi.mocked(postpeckerApi.listWorkspaceTree).mockResolvedValue({ folders: [], requests: [], items: [{ id: 'c', auth: { type: 'none' } } as Collection] });
    const send = vi.spyOn(postpeckerApi, 'executeViaBackend').mockResolvedValue(result);
    await executeRequestRun({ request, executionMode: 'backend-runner', environmentVariables: [] });
    expect(refresh).not.toHaveBeenCalled(); expect(send.mock.calls[0]![0].request.auth.type).toBe('inherit');
  });
  it('never sends to the target after logout during token refresh', async () => {
    const refresh = setup('collection'); let complete!: (value: { accessToken: string }) => void;
    refresh.mockImplementation(() => new Promise(resolve => { complete = resolve; })); const send = vi.spyOn(postpeckerApi, 'executeViaBackend').mockResolvedValue(result);
    const pending = executeRequestRun({ request, executionMode: 'backend-runner', environmentVariables: [] });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled()); useAppStore.getState().setAuthToken(null); complete({ accessToken: 'fresh' });
    expect(await pending).toBeNull(); expect(send).not.toHaveBeenCalled();
  });
});
