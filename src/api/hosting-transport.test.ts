import { afterEach, expect, it, vi } from 'vitest';
import { postpeckerApi, setSessionToken } from './client.js';

afterEach(() => { vi.restoreAllMocks(); setSessionToken(null); });

const operations = [
  ['collection delete', 'DELETE', () => postpeckerApi.deleteCollection('collection with space')],
  ['collection leave', 'DELETE', () => postpeckerApi.leaveCollection('collection')],
  ['folder delete', 'DELETE', () => postpeckerApi.deleteFolder('folder')],
  ['folder update', 'PATCH', () => postpeckerApi.updateFolder('folder', { name: 'Updated' })],
  ['request delete', 'DELETE', () => postpeckerApi.deleteRequest('request')],
  ['environment delete', 'DELETE', () => postpeckerApi.deleteEnvironment('env', 'workspace')],
  ['email inbox delete', 'DELETE', () => postpeckerApi.deleteEmailInbox('inbox')],
  ['email inbox rename', 'PATCH', () => postpeckerApi.renameEmailInbox('inbox', 'Updated')],
  ['email message delete', 'DELETE', () => postpeckerApi.deleteEmailMessage('inbox', 'message')],
  ['email clear', 'DELETE', () => postpeckerApi.clearEmailMessages('inbox')],
  ['example delete', 'DELETE', () => postpeckerApi.deleteExample('example')],
  ['spec delete', 'DELETE', () => postpeckerApi.deleteSpec('spec')],
  ['catalog unpublish', 'DELETE', () => postpeckerApi.unpublishCatalog('catalog')],
  ['webhook clear', 'DELETE', () => postpeckerApi.clearWebhookEvents('capture')],
  ['vault delete', 'DELETE', () => postpeckerApi.deleteManagedSecret('workspace', 'secret')],
  ['tunnel delete', 'DELETE', () => postpeckerApi.deleteTunnel('tunnel')],
] as const;

it.each(operations)('uses POST transport on method-restricted hosts: %s', async (_name, originalMethod, operation) => {
  setSessionToken('synthetic-browser-session');
  const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    if (init?.method !== 'POST') throw new TypeError('Method blocked by hosting layer');
    expect(new Headers(init.headers).get('X-HTTP-Method-Override')).toBe(originalMethod);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer synthetic-browser-session');
    return new Response('{"deleted":true,"ok":true}');
  });
  await operation();
  expect(send).toHaveBeenCalledTimes(1);
});

it('retains normal reads and native POST requests without a method override', async () => {
  const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{"items":[]}'));
  await postpeckerApi.listWorkspaces();
  await postpeckerApi.logout();
  expect(send.mock.calls[0]?.[1]?.method).toBeUndefined();
  expect(send.mock.calls[1]?.[1]?.method).toBe('POST');
  for (const [, init] of send.mock.calls) expect(new Headers(init?.headers).has('X-HTTP-Method-Override')).toBe(false);
});

it('preserves PUT JSON payloads while using POST transport', async () => {
  const rules = { summarySeverity: 'warning' as const, operationIdSeverity: 'warning' as const, requireAuthentication: true, requireTags: false, requireHttps: true, requiredResponses: ['200'] };
  const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('X-HTTP-Method-Override')).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual(rules);
    return new Response('{}');
  });
  await postpeckerApi.saveDesignRules('workspace', rules);
  expect(send).toHaveBeenCalledTimes(1);
});

it('does not retry an ambiguous failed deletion', async () => {
  const send = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(postpeckerApi.deleteCollection('collection')).rejects.toMatchObject({ status: 0 });
  expect(send).toHaveBeenCalledTimes(1);
});

it('explains an older backend without hiding real resource-not-found errors', async () => {
  const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{"code":"HTTP_404","message":"Cannot POST /api/v1/collections/fixture"}', { status: 404 }));
  await expect(postpeckerApi.deleteCollection('fixture')).rejects.toThrow('updated SilkKite backend');
  send.mockImplementation(async () => new Response('{"code":"COLLECTION_NOT_FOUND","message":"Collection not found"}', { status: 404 }));
  await expect(postpeckerApi.deleteCollection('fixture')).rejects.toThrow('Collection not found');
  expect(send).toHaveBeenCalledTimes(2);
});
