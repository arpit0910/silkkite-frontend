import { afterEach, expect, it, vi } from 'vitest';
import { postpeckerApi, setSessionToken } from './client.js';
import { RequestDefinitionSchema } from '../contracts/index.js';
import type { Collection } from '../contracts/index.js';
import type { SidebarPreferencesPatch } from '../contracts/sidebar-preferences.js';

afterEach(() => { vi.restoreAllMocks(); setSessionToken(null); });

it('saves sidebar and collection settings on hosts that block PATCH requests', async () => {
  setSessionToken('test-session');
  const preferences: SidebarPreferencesPatch = { position: 'right', expandedByWorkspace: { ws: { col: false } } };
  const collection: Collection = { description: '', auth: { type: 'none' }, scripts: { preRequest: { code: '', approved: true }, postResponse: { code: '', approved: true } }, sortOrder: 0, id: 'col with space', workspaceId: 'ws', name: 'Collection', version: 2, variables: [{ id: 'base', key: 'baseUrl', value: 'https://updated.example.test', enabled: true, isSecret: false }] };
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (init?.method === 'PATCH') throw new TypeError('Failed to fetch');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-session');
    if (String(input).endsWith('/me/preferences')) {
      expect(JSON.parse(String(init?.body))).toEqual(preferences);
      return new Response(JSON.stringify(preferences));
    }
    expect(String(input)).toMatch(/\/collections\/col%20with%20space\/update$/);
    expect(JSON.parse(String(init?.body))).toEqual({ variables: collection.variables, expectedVersion: 1 });
    return new Response(JSON.stringify(collection));
  });
  expect(await postpeckerApi.patchSidebarPreferences(preferences)).toMatchObject(preferences);
  expect(await postpeckerApi.updateCollection(collection.id, { variables: collection.variables, expectedVersion: 1 })).toEqual(collection);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('saves requests through POST so the Save shortcut works on shared hosting', async () => {
  const request = RequestDefinitionSchema.parse({ id: 'req', workspaceId: 'ws', collectionId: 'col', name: 'Request', urlTemplate: 'https://example.test' });
  const save = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(request)));
  await postpeckerApi.updateRequest('req', { name: 'Updated', expectedVersion: 1 });
  expect(save).toHaveBeenCalledWith(expect.stringContaining('/requests/req/update'), expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'Updated', expectedVersion: 1 }) }));
});

it('changes roles, revokes invitations and removes members using hosting-compatible POST routes', async () => {
  const calls: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (init?.method !== 'POST') throw new TypeError('Blocked by host');
    calls.push(String(input));
    return new Response(JSON.stringify({ deleted: true }));
  });
  await postpeckerApi.updateOrgMemberRole('org space', 'member space', 'VIEWER');
  await postpeckerApi.revokeInvitation('org space', 'invite space');
  await postpeckerApi.removeOrgMember('org space', 'member space');
  expect(calls).toEqual([
    '/api/v1/organisations/org%20space/members/member%20space/update',
    '/api/v1/organisations/org%20space/invitations/invite%20space/revoke',
    '/api/v1/organisations/org%20space/members/member%20space/remove',
  ]);
});
