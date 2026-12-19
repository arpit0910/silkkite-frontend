import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiClientError, setSessionToken } from './client.js';
import { recoverWorkspaceConnection } from './connection-recovery.js';

const clients: QueryClient[] = [], subscriptions: Array<() => void> = [];
afterEach(() => { subscriptions.splice(0).forEach(unsubscribe => unsubscribe()); clients.splice(0).forEach(client => client.clear()); setSessionToken(null); vi.restoreAllMocks(); });
function client() { const value = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }); clients.push(value); return value; }
function observe(value: QueryClient, key: string[], error?: Error) {
  const read = vi.fn();
  if (error) read.mockRejectedValueOnce(error);
  read.mockResolvedValue({ healthy: true });
  const observer = new QueryObserver(value, { queryKey: key, queryFn: read });
  subscriptions.push(observer.subscribe(() => {})); return read;
}
it.each([0, 408, 500, 503])('recovers failed active metadata reads after reconnection: HTTP %s', async status => {
  setSessionToken('current-session'); const value = client();
  const read = observe(value, ['me', 'current-session'], new ApiClientError(status, 'Temporary outage'));
  await vi.waitFor(() => expect(value.getQueryState(['me', 'current-session'])?.status).toBe('error'));
  await recoverWorkspaceConnection(value, 'current-session', 'workspace');
  expect(value.getQueryData(['me', 'current-session'])).toEqual({ healthy: true }); expect(read).toHaveBeenCalledTimes(2);
  await recoverWorkspaceConnection(value, 'current-session', 'workspace'); expect(read).toHaveBeenCalledTimes(2);
});
it('does not refetch permission failures, other sessions/workspaces or healthy queries', async () => {
  setSessionToken('current-session'); const value = client();
  const keys = [['workspaces', 'current-session'], ['me', 'other-session'], ['workspace-tree', 'other-workspace', 'current-session'], ['environments', 'workspace', 'current-session'], ['unrelated', 'current-session']];
  const reads = keys.map((key, index) => observe(value, key, index === 3 ? undefined : new ApiClientError(index === 0 ? 403 : 503, 'Fixture')));
  await vi.waitFor(() => keys.forEach(key => expect(value.getQueryState(key)?.fetchStatus).toBe('idle')));
  await recoverWorkspaceConnection(value, 'current-session', 'workspace');
  reads.forEach(read => expect(read).toHaveBeenCalledTimes(1));
});
it('refuses a reconnect callback belonging to an old signed-out session', async () => {
  setSessionToken('previous-session'); const value = client();
  const read = observe(value, ['me', 'previous-session'], new ApiClientError(503, 'Outage'));
  await vi.waitFor(() => expect(value.getQueryState(['me', 'previous-session'])?.status).toBe('error'));
  setSessionToken('new-session'); await recoverWorkspaceConnection(value, 'previous-session', 'workspace'); expect(read).toHaveBeenCalledTimes(1);
});
it('leaves inactive failed queries dormant until their screen is used again', async () => {
  setSessionToken('current-session'); const value = client(); const read = vi.fn().mockRejectedValue(new ApiClientError(503, 'Outage'));
  await expect(value.fetchQuery({ queryKey: ['history', 'workspace', 'current-session'], queryFn: read })).rejects.toThrow('Outage');
  await recoverWorkspaceConnection(value, 'current-session', 'workspace'); expect(read).toHaveBeenCalledTimes(1);
});
