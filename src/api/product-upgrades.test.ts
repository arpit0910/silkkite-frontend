import { describe, expect, it } from 'vitest';
import { API_TEMPLATES, buildTemplateContent } from './catalog-templates.js';
import { buildAiDiagnostics } from './ai-assistance.js';
import { RequestDefinitionSchema, type RunResult } from '../contracts/index.js';

describe('template and diagnostic boundaries', () => {
  it('builds configurable templates with example bodies, path parameters and inherited bearer auth', () => {
    for (const template of API_TEMPLATES) {
      const doc = JSON.parse(buildTemplateContent(template.id, 'https://127.0.0.1:8443/v1'));
      expect(doc.servers[0].url).toBe('https://127.0.0.1:8443/v1'); expect(doc.openapi).toBe('3.1.0');
      expect(Object.values(doc.paths).flatMap(path => Object.keys(path as object))).toHaveLength(template.operations.length);
    }
    const crud = JSON.parse(buildTemplateContent('resource-crud', 'http://localhost:3000'));
    expect(crud.paths['/items/{id}'].get.parameters[0]).toMatchObject({ name: 'id', in: 'path', required: true });
    expect(crud.paths['/items'].post.requestBody.content['application/json'].example).toEqual({ name: 'Example item' });
    const bearer = JSON.parse(buildTemplateContent('bearer-auth', 'http://localhost:3000'));
    expect(bearer.security).toEqual([{ bearerAuth: [] }]);
    expect(bearer.components.securitySchemes.bearerAuth).toMatchObject({ scheme: 'bearer' });
    for (const url of ['file:///etc/passwd', 'http://user:password@localhost', 'http://localhost?token=secret']) expect(() => buildTemplateContent('local-health', url)).toThrow();
  });
  it('shares diagnostic metadata without copying request or response secrets', () => {
    const request = RequestDefinitionSchema.parse({ id: 'r', workspaceId: 'w', collectionId: 'c', name: 'secret-sentinel', method: 'POST', urlTemplate: 'http://localhost:3000/secret-sentinel?token=secret-sentinel', auth: { type: 'bearer', token: 'secret-sentinel', prefix: 'Bearer' }, body: { mode: 'raw', raw: 'secret-sentinel' }, headers: [{ id: 'h', key: 'X-Token', value: 'secret-sentinel', enabled: true }] });
    const response = { executionMode: 'local-agent', statusCode: null, error: { category: 'tls', code: 'CERT_HAS_EXPIRED', message: 'secret-sentinel' }, timings: { totalMs: 12 }, assertions: [{ passed: false, name: 'secret-sentinel' }], bodyText: 'secret-sentinel', cookies: ['secret-sentinel'] } as unknown as RunResult;
    const summary = buildAiDiagnostics(request, response);
    expect(summary).toMatchObject({ localTarget: true, errorCategory: 'tls', failedAssertions: 1, method: 'POST' });
    expect(JSON.stringify(summary)).not.toContain('secret-sentinel');
  });
});
