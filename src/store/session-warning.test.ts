import { afterEach, expect, it, vi } from 'vitest';
import { useAppStore } from './useAppStore.js';
import { getSessionToken, postpeckerApi, setSessionToken } from '../api/client.js';

const previousState = useAppStore.getState();
const previousToken = getSessionToken();
afterEach(() => { vi.restoreAllMocks(); setSessionToken(previousToken); useAppStore.setState(previousState); });

it('clears the old invalid-token warning after a successful new sign-in', () => {
  useAppStore.getState().setAuthToken('expired-fixture');
  useAppStore.getState().setAuthToken(null);
  useAppStore.getState().setSessionRevokedMessage('Bearer session token is invalid or expired');
  useAppStore.getState().setAuthToken('fresh-fixture');
  expect(useAppStore.getState().sessionToken).toBe('fresh-fixture');
  expect(useAppStore.getState().sessionRevokedMessage).toBeNull();
});

it('clears a previous warning when authentication reapplies the same valid token', () => {
  useAppStore.getState().setAuthToken('fresh-fixture');
  useAppStore.getState().setSessionRevokedMessage('Previous sign-in failed');
  useAppStore.getState().setAuthToken('fresh-fixture');
  expect(useAppStore.getState().sessionRevokedMessage).toBeNull();
});

it('retains a real session failure until sign-in or explicit dismissal', () => {
  useAppStore.getState().setAuthToken(null);
  useAppStore.getState().setSessionRevokedMessage('Current session expired');
  expect(useAppStore.getState().sessionRevokedMessage).toBe('Current session expired');
  useAppStore.getState().setSessionRevokedMessage(null);
  expect(useAppStore.getState().sessionRevokedMessage).toBeNull();
});

it('does not let a late invalid-token response clear a new sign-in', async () => {
  useAppStore.getState().setAuthToken('old-fixture');
  let finish!: (response: Response) => void;
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = postpeckerApi.me();
  useAppStore.getState().setAuthToken('new-fixture');
  finish(new Response('{"code":"INVALID_TOKEN","message":"Bearer session token is invalid or expired"}', { status: 401 }));
  await expect(pending).rejects.toThrow('Session changed');
  expect(getSessionToken()).toBe('new-fixture');
  expect(useAppStore.getState().sessionRevokedMessage).toBeNull();
});
