import { buildSpecCiWorkflow } from './ci-workflow.js';
import { afterEach, expect, it, vi } from 'vitest';
import { API_TEMPLATES, buildTemplateContent, templateOperationId } from './catalog-templates.js';
import { buildAiDiagnostics } from './ai-assistance.js';
import { executeRequestRun } from './runner.js';
import { postpeckerApi } from './client.js';
import { RequestDefinitionSchema, type RunResult } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
const initial = useAppStore.getState();
afterEach(() => { vi.restoreAllMocks(); useAppStore.setState(initial); });
it('configures selected template operations, names, paths and form/file starter bodies', () => {
  expect(API_TEMPLATES.length).toBeGreaterThanOrEqual(14);
  const template = API_TEMPLATES.find(item => item.id === 'resource-crud')!;
  const doc = JSON.parse(buildTemplateContent(template.id, 'http://localhost:3000/v1', { name: 'Customers', resourcePath: '/customers', selectedOperations: template.operations.slice(0, 2).map(templateOperationId) }));
  expect(doc.info.title).toBe('Customers'); expect(Object.keys(doc.paths)).toEqual(['/customers']); expect(Object.keys(doc.paths['/customers'])).toEqual(['get', 'post']);
  expect(JSON.parse(buildTemplateContent('file-upload', 'https://example.test')).paths['/files'].post.requestBody.content['multipart/form-data'].schema.properties.file.format).toBe('binary');
  expect(JSON.parse(buildTemplateContent('form-login', 'https://example.test')).paths['/login'].post.requestBody.content['application/x-www-form-urlencoded']).toBeTruthy();
  expect(() => buildTemplateContent(template.id, 'https://example.test', { selectedOperations: [] })).toThrow();
  expect(() => buildTemplateContent(template.id, 'https://example.test', { resourcePath: '/items?token=x' })).toThrow();
});
it('resolves vault references only at send time, blocks redirects and keeps runtime values out of console records', async () => {
  const secret = 'runtime-secret-sentinel';
  const draft = RequestDefinitionSchema.parse({ id: 'vault-request', workspaceId: 'w', collectionId: 'c', name: 'Vault', urlTemplate: '{{baseUrl}}/items', auth: { type: 'none' }, headers: [{ id: 'h', key: 'Authorization', value: 'Bearer {{apiToken}}', enabled: true }] });
  const resolve = vi.spyOn(postpeckerApi, 'resolveManagedSecrets').mockResolvedValue({ values: [{ reference: 'vault://team/api', value: secret }] });
  const send = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { headers: { 'X-Response-Value': secret } }));
  await executeRequestRun({ request: draft, executionMode: 'browser-direct', environmentVariables: [{ id: 'base', key: 'baseUrl', value: 'https://api.example.test', enabled: true, isSecret: false }], globalVariables: [{ id: 's', key: 'apiToken', value: '', enabled: true, isSecret: true, secretRef: 'vault://team/api' }] });
  expect(resolve).toHaveBeenCalledWith('w', ['vault://team/api'], 'https://api.example.test', expect.any(AbortSignal));
  expect(send).toHaveBeenCalledWith('https://api.example.test/items', expect.objectContaining({ redirect: 'error' }));
  expect(new Headers(send.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe(`Bearer ${secret}`);
  expect(JSON.stringify(useAppStore.getState().consoleEntries)).not.toContain(secret);
  expect(draft.headers[0]?.value).toBe('Bearer {{apiToken}}');
});
it('retains only successful-run measurements for AI comparisons and clears them on sign-out', () => {
  const result = { runId: 'r', requestId: 'request', status: 'completed', statusCode: 200, executionMode: 'local-agent', byteCount: 25, timings: { totalMs: 10 }, assertions: [], bodyText: 'secret-sentinel' } as unknown as RunResult;
  useAppStore.getState().setResponse('request', result);
  useAppStore.getState().setResponse('request', { ...result, statusCode: 500 });
  const baseline = useAppStore.getState().successfulBaselinesByRequestId.request;
  expect(baseline).toEqual({ statusCode: 200, executionMode: 'local-agent', byteCount: 25, totalMs: 10 });
  const draft = RequestDefinitionSchema.parse({ id: 'request', workspaceId: 'w', collectionId: 'c', name: 'Test', urlTemplate: 'https://example.test' });
  expect(JSON.stringify(buildAiDiagnostics(draft, { ...result, statusCode: 500 }, baseline))).not.toContain('secret-sentinel');
  useAppStore.getState().setAuthToken(null); expect(useAppStore.getState().successfulBaselinesByRequestId).toEqual({});
});

it('checks release drafts against the target branch baseline and mounts inputs read-only', () => {
  const workflow = buildSpecCiWorkflow();
  expect(workflow).toContain('github.event.pull_request.base.sha');
  expect(workflow).toContain('git show "$BASE_REF:specs/baseline.yaml"');
  expect(workflow).toContain('check-spec /workspace/specs/openapi.yaml');
  expect(workflow).toContain('/workspace:ro');
  expect(workflow).not.toContain('pull_request_target');
});
