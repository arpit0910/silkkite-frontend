import { afterEach, expect, it, vi } from 'vitest';
import { executeBrowserDirect, postpeckerApi } from './client.js';
import { executeRequestRun } from './runner.js';
import { RequestDefinitionSchema, type Collection, type Workspace } from '../contracts/index.js';
import { inspectRequestPreflight } from './preflight.js';
import { useAppStore } from '../store/useAppStore.js';

const request = RequestDefinitionSchema.parse({ id: 'local-regression', workspaceId: 'w', collectionId: 'c', name: 'Local', urlTemplate: '{{baseUrl}}/health', auth: { type: 'none' } });
const initial = useAppStore.getState();
afterEach(() => { vi.restoreAllMocks(); useAppStore.setState(initial); });

it('uses local environment overrides and honours redirect/cookie settings in Browser Direct', async () => {
  const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
  const result = await executeBrowserDirect({ ...request, settings: { ...request.settings, followRedirects: false, sendCookies: false } }, [{ key: 'baseUrl', value: 'https://production.example.com', localOverride: 'http://localhost:3000', enabled: true }], new AbortController().signal);
  expect(result.status).toBe('completed');
  expect(send).toHaveBeenCalledWith('http://localhost:3000/health', expect.objectContaining({ redirect: 'error', credentials: 'omit' }));
});

it.each(['collection', 'workspace'] as const)('uses inherited %s bearer credentials without a managed OAuth session', async source => {
  const auth = { type: 'bearer' as const, token: 'local-test-token', prefix: 'Bearer' };
  vi.spyOn(postpeckerApi, 'listWorkspaceTree').mockResolvedValue({ folders: [], requests: [], items: [{ id: 'c', auth: source === 'collection' ? auth : { type: 'inherit' } } as Collection] });
  vi.spyOn(postpeckerApi, 'listWorkspaces').mockResolvedValue({ items: [{ id: 'w', defaultAuth: auth } as Workspace] });
  const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
  const result = await executeRequestRun({ request: { ...request, auth: { type: 'inherit' } }, executionMode: 'browser-direct', environmentVariables: [{ id: 'base', key: 'baseUrl', value: 'http://127.0.0.1:3000', enabled: true, isSecret: false }] });
  expect(result?.status).toBe('completed');
  expect(new Headers(send.mock.calls[0]?.[1]?.headers).get('authorization')).toBe('Bearer local-test-token');
});

it('explains backend connection failures without reporting them as target API responses', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
  const result = await executeRequestRun({ request, executionMode: 'backend-runner', environmentVariables: [] });
  expect(result?.error).toMatchObject({ code: 'BACKEND_UNREACHABLE', message: expect.stringContaining('backend is running') });
});

it('explains an HTML proxy fallback instead of displaying a JSON parser error', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<!doctype html><html></html>'));
  await expect(postpeckerApi.health()).rejects.toThrow('proxy points to the backend');
});

it('explains Browser Direct limitations for self-signed HTTPS and scripts', () => {
  const draft = { ...request, urlTemplate: 'https://127.0.0.1:3000', settings: { ...request.settings, verifyTls: false }, scripts: { ...request.scripts, preRequest: { code: 'pm.environment.set("token", "example");', approved: true } } };
  const scopes = { environment: [], collection: [], global: [] };
  expect(inspectRequestPreflight(draft, scopes, 'browser-direct').issues.map(issue => issue.code)).toEqual(['browser-tls', 'browser-scripts']);
  expect(inspectRequestPreflight(draft, scopes, 'local-agent').issues).toEqual([]);
});

it('uses workspace auth for a standalone Browser Direct request even when collections exist', async () => {
  vi.spyOn(postpeckerApi,'listWorkspaceTree').mockResolvedValue({folders:[],requests:[],items:[{id:'c',auth:{type:'bearer',token:'collection-secret',prefix:'Bearer'}} as Collection]});
  vi.spyOn(postpeckerApi,'listWorkspaces').mockResolvedValue({items:[{id:'w',defaultAuth:{type:'bearer',token:'workspace-secret',prefix:'Bearer'}} as Workspace]});
  const send = vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response('{}'));
  const result = await executeRequestRun({request:{...request,collectionId:null,auth:{type:'inherit'}},executionMode:'browser-direct',environmentVariables:[{id:'base',key:'baseUrl',value:'http://127.0.0.1:3000',enabled:true,isSecret:false}]});
  expect(result?.status).toBe('completed');expect(new Headers(send.mock.calls[0]?.[1]?.headers).get('authorization')).toBe('Bearer workspace-secret');
});
