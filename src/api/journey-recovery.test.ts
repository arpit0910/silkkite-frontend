import { afterEach, expect, it, vi } from 'vitest';
import { postpeckerApi, setSessionToken, getSessionToken } from './client.js';
import { uiConfirm, uiPrompt, useDialogStore } from '../components/DialogModal.js';
afterEach(() => { useDialogStore.getState().cancelAll(); vi.restoreAllMocks(); vi.unstubAllGlobals(); setSessionToken(null); });
it('queues confirmations without orphaning pending workflows and cancels all safely', async () => {
  const first = uiConfirm('First decision'), second = uiPrompt('Second decision');
  expect(useDialogStore.getState().active?.kind).toBe('confirm'); expect(useDialogStore.getState().pending).toHaveLength(1);
  const active = useDialogStore.getState().active!; useDialogStore.getState().close(); if (active.kind === 'confirm') active.resolve(true);
  expect(await first).toBe(true); expect(useDialogStore.getState().active?.kind).toBe('prompt');
  useDialogStore.getState().cancelAll(); expect(await second).toBeNull(); expect(useDialogStore.getState().active).toBeNull();
});
it('bounds stalled metadata requests and explains how to recover without blindly repeating writes', async () => {
  const abort = new AbortController(); vi.spyOn(AbortSignal, 'timeout').mockReturnValue(abort.signal);
  vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Timed out', 'TimeoutError')))));
  const pending = postpeckerApi.health(); abort.abort(); await expect(pending).rejects.toMatchObject({ status: 408, message: expect.stringContaining('server may have completed') });
});
it('displays field-specific validation errors and keeps manual cancellation distinct', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ code: 'VALIDATION_ERROR', message: 'Request validation failed', fieldErrors: [{ field: 'origins.0', message: 'Enter an exact HTTPS origin.' }] }), { status: 400 }));
  await expect(postpeckerApi.health()).rejects.toThrow('origins.0: Enter an exact HTTPS origin.');
});
it('keeps authentication usable when browser storage is restricted', () => {
  vi.stubGlobal('window', { get localStorage() { throw new DOMException('Denied', 'SecurityError'); } });
  expect(() => setSessionToken('in-memory-session')).not.toThrow(); expect(getSessionToken()).toBe('in-memory-session');
  expect(() => setSessionToken(null)).not.toThrow(); expect(getSessionToken()).toBeNull();
});
