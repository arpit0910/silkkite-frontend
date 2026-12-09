import { afterEach, expect, it, vi } from 'vitest';
import { postpeckerApi, setSessionToken } from './client.js';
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
    if (String(input).endsWith('/me/sidebar-preferences')) {
      expect(JSON.parse(String(init?.body))).toEqual(preferences);
      return new Response(JSON.stringify(preferences));
    }
    expect(String(input)).toMatch(/\/collections\/col%20with%20space\/update$/);
    expect(JSON.parse(String(init?.body))).toEqual({ variables: collection.variables, expectedVersion: 1 });
    return new Response(JSON.stringify(collection));
  });
  expect(await postpeckerApi.patchSidebarPreferences(preferences)).toEqual(preferences);
  expect(await postpeckerApi.updateCollection(collection.id, { variables: collection.variables, expectedVersion: 1 })).toEqual(collection);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
