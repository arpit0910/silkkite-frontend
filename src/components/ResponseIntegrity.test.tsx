import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RequestDefinitionSchema, type RunResult } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
import { ResponseInspector } from './ResponseInspector.js';

// SSR otherwise reads Zustand's startup snapshot instead of this test's live fixture state.
vi.mock('../store/useAppStore.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../store/useAppStore.js')>();
  const snapshot = (selector?: (state: ReturnType<typeof actual.useAppStore.getState>) => unknown) => {
    const state = actual.useAppStore.getState();
    return selector ? selector(state) : state;
  };
  return { ...actual, useAppStore: Object.assign(snapshot, actual.useAppStore) };
});

const initial = useAppStore.getState();
afterEach(() => useAppStore.setState(initial, true));
it.each([
  ['{"id":9007199254740993}', ['9007199254740993']],
  ['{"role":"reader","role":"editor"}', ['reader', 'editor']],
  ['{"decimal":0.10000000000000001,"exponent":1e999}', ['0.10000000000000001', '1e999']],
])('preserves received JSON in the default rendered response view: %s', (bodyText, values) => {
  const request = RequestDefinitionSchema.parse({ id: 'integrity', workspaceId: 'fixture', name: 'Fixture', urlTemplate: 'https://example.test' });
  useAppStore.getState().openRequestTab(request);
  const response: RunResult = { runId: 'fixture', requestId: request.id, executionMode: 'backend-runner', status: 'completed', statusCode: 200, statusText: 'OK', bodyText, bodyBase64: null, contentType: 'application/json', byteCount: bodyText.length, headers: [], cookies: [], assertions: [], consoleOutput: [], timings: { totalMs: 1, dnsMs: null, connectMs: null, tlsMs: null, ttfbMs: null, downloadMs: null }, error: null, truncated: false, startedAt: '', finishedAt: '' };
  useAppStore.getState().setResponse(request.id, response);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  try {
    const markup = renderToStaticMarkup(<QueryClientProvider client={client}><ResponseInspector /></QueryClientProvider>);
    for (const value of values) expect(markup).toContain(value);
  } finally { client.clear(); }
});
