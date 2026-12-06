import { describe, expect, it } from 'vitest';
import { RequestDefinitionSchema, type Collection, type Folder } from '../contracts/index.js';
import { getImportReadiness } from './import-readiness.js';

const request = (extra: Record<string, unknown> = {}) => RequestDefinitionSchema.parse({ id: 'req', workspaceId: 'ws', collectionId: 'col', name: 'Get order', ...extra });
const collection: Collection = { id: 'col', workspaceId: 'ws', name: 'Orders', description: '', auth: { type: 'bearer', token: '{{token}}', prefix: 'Bearer' }, variables: [], scripts: { preRequest: { code: '', approved: true }, postResponse: { code: '', approved: true } }, version: 1, sortOrder: 0 };

describe('import readiness guidance', () => {
  it('finds unprovided references across URL, enabled fields, bodies and inherited authentication without exposing values', () => {
    const result = getImportReadiness({ collection, folders: [], requests: [request({ urlTemplate: '{{baseUrl}}/orders/{{orderId}}', headers: [{ id: 'a', key: 'X-Test', value: '{{disabled}}', enabled: false }, { id: 'b', key: 'X-Trace', value: '{{$guid}}', enabled: true }], body: { mode: 'raw', raw: '{"customer":"{{customerId}}"}', contentType: 'application/json' } })] });
    expect(result.variablesToConfigure).toEqual(['baseUrl', 'customerId', 'orderId', 'token']);
    expect(result.authenticatedRequests).toBe(1);
  });

  it('recognises imported values and secret references, while following referenced variable values', () => {
    const vars = [['baseUrl', '{{host}}/v1'], ['host', 'https://example.test'], ['blank', ''], ['disabled', 'supplied']].map(([key, value]) => ({ id: key!, key: key!, value: value!, enabled: key !== 'disabled', isSecret: false }));
    const result = getImportReadiness({ collection: { ...collection, variables: [...vars, { id: 'token', key: 'token', value: '', enabled: true, isSecret: true, secretRef: 'vault-ref' }] }, folders: [], requests: [request({ urlTemplate: '{{baseUrl}}/{{blank}}/{{disabled}}' })] });
    expect(result.variablesToConfigure).toEqual(['blank', 'disabled']);
    expect(JSON.stringify(result)).not.toContain('vault-ref');
    expect(JSON.stringify(result)).not.toContain('https://example.test');
  });

  it('resolves folder authentication inheritance and explicit no-auth without looping on malformed folder parents', () => {
    const folder: Folder = { id: 'folder', collectionId: 'col', workspaceId: 'ws', parentFolderId: 'folder', name: 'Folder', description: '', auth: { type: 'inherit' }, scripts: collection.scripts, sortOrder: 0, version: 1 };
    const result = getImportReadiness({ collection, folders: [folder], requests: [request({ folderId: 'folder' }), request({ id: 'public', auth: { type: 'none' } })] });
    expect(result.authenticatedRequests).toBe(1);
  });

  it('handles standalone requests and environment imports', () => {
    expect(getImportReadiness({ requests: [request()], folders: [] })).toEqual({ variablesToConfigure: [], authenticatedRequests: 0 });
    expect(getImportReadiness({ requests: [], folders: [], environment: { id: 'env', workspaceId: 'ws', name: 'Staging', variables: [{ id: 'url', key: 'url', value: '{{host}}', enabled: true, isSecret: false }], isActive: false, version: 1 } }).variablesToConfigure).toEqual(['host']);
  });
});
