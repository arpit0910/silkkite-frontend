import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RequestVariables } from './RequestVariables.js';
import { useAppStore } from '../store/useAppStore.js';
import type { Collection, Environment } from '../contracts/index.js';
vi.mock('../store/useAppStore.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store/useAppStore.js')>();
  return { ...actual, useAppStore: Object.assign(() => actual.useAppStore.getState(), actual.useAppStore) };
});
const original = useAppStore.getState();
afterEach(() => useAppStore.setState(original));
it('shows effective scope and value together, masks secrets and labels device-local globals', () => {
  useAppStore.setState({ activeWorkspaceId: 'ws', userRole: 'EDITOR', globalVariablesByWorkspace: { ws: [{ id: 'g', key: 'global', value: 'local-value', enabled: true, isSecret: false }] } });
  const collection = { id: 'col', workspaceId: 'ws', name: 'API', variables: [{ id: 'base', key: 'baseUrl', value: 'https://collection.test', enabled: true, isSecret: false }] } as Collection;
  const environment = { id: 'env', workspaceId: 'ws', name: 'Staging', variables: [{ id: 'base', key: 'baseUrl', value: 'https://staging.test', enabled: true, isSecret: false }, { id: 'secret', key: 'token', value: 'must-never-appear', enabled: true, isSecret: true }] } as Environment;
  const client = new QueryClient();
  const html = renderToStaticMarkup(<QueryClientProvider client={client}><RequestVariables names={['baseUrl', 'token', 'global', 'missing']} collection={collection} environment={environment} /></QueryClientProvider>);
  expect(html).toContain('https://staging.test'); expect(html).not.toContain('https://collection.test');
  expect(html).toContain('Environment · Staging'); expect(html).toContain('Global · this device');
  expect(html).not.toContain('must-never-appear'); expect(html).toContain('Not set');
  client.clear();
});
