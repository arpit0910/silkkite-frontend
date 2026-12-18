import { describe, expect, it, vi } from 'vitest';
import { executeBrowserDirect, postpeckerApi, validateRequestTarget } from './api/client.js';
import { enqueueOfflineOperation, flushOfflineQueue, loadOfflineQueue } from './api/offlineQueue.js';
import { cancelRequestRun, executeRequestRun } from './api/runner.js';
import { applyPathVariables, beautifyJson, extractPathVariables, extractTemplateVariables, generateCodeSnippet, resolveUrlPreview } from './components/RequestEditor.js';
import { uiConfirmWithTypedName, uiPrompt, useDialogStore } from './components/DialogModal.js';
import { FAQ_ITEMS, FEATURES_SECTIONS, HELP_GUIDES } from './components/InfoPages.js';
import { LANDING_HIGHLIGHTS } from './components/LandingPage.js';
import { parseBulkVariablesInput } from './components/Sidebar.js';
import { extractJsonPathValue, formatResponseBody, generatePmTestsFromResponse, generateTypesFromJson, validateResponseContract } from './components/ResponseInspector.js';
import { RequestDefinitionSchema } from './contracts/index.js';
import { useAppStore } from './store/useAppStore.js';
import { methodTone } from './ui/index.js';

describe('postpecker-frontend', () => {
  it('opens tabs, tracks dirty state, and marks saved cleanly', () => {
    const store = useAppStore.getState();
    store.openRequestTab({
      id: 'req-1',
      workspaceId: 'ws-default',
      collectionId: 'col-1',
      folderId: null,
      name: 'Health',
      protocol: 'http',
      method: 'GET',
      urlTemplate: 'http://127.0.0.1:4000/api/v1/health/live',
      queryParams: [],
      headers: [],
      auth: { type: 'inherit' },
      body: { mode: 'none' },
      scripts: {
        preRequest: { code: '', approved: true },
        postResponse: { code: '', approved: true },
      },
      settings: {
        timeoutMs: 30000,
        followRedirects: true,
        maxRedirects: 10,
        verifyTls: true,
        decompress: true,
        maxResponseBytes: 10485760,
        preserveHeaderOrder: false,
        engine: 'auto',
        sendCookies: true,
        storeCookies: true,
        forwardAuthOnCrossOriginRedirect: false,
      },
      documentation: '',
      sortOrder: 0,
      version: 1,
    });

    expect(useAppStore.getState().openTabs).toHaveLength(1);
    useAppStore.getState().updateActiveDraft((prev) => ({ ...prev, method: 'POST' }));
    expect(useAppStore.getState().openTabs[0]?.dirty).toBe(true);

    const updated = { ...useAppStore.getState().openTabs[0]!.draft, version: 2 };
    useAppStore.getState().markTabSaved(updated);
    expect(useAppStore.getState().openTabs[0]?.dirty).toBe(false);
    expect(useAppStore.getState().openTabs[0]?.savedVersion).toBe(2);
    expect(methodTone('POST')).toBe('info');
  });

  it('distinguishes browser-direct timeout from user cancellation', async () => {
    const request = RequestDefinitionSchema.parse({
      id: 'slow', workspaceId: 'ws', collectionId: 'col', name: 'Slow',
      urlTemplate: 'https://example.test/', settings: { timeoutMs: 100 },
    });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      }),
    );
    try {
      const timedOut = await executeBrowserDirect(request, [], new AbortController().signal);
      expect(timedOut.status).toBe('failed');
      expect(timedOut.error?.category).toBe('timeout');
      const controller = new AbortController();
      const pending = executeBrowserDirect(request, [], controller.signal);
      controller.abort();
      const cancelled = await pending;
      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.error?.category).toBe('cancelled');
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('tracks concurrent runs per request, handles repeated cancel clicks, and distinguishes network errors', async () => {
    const req1 = RequestDefinitionSchema.parse({
      id: 'req-concurrent-1', workspaceId: 'ws', collectionId: 'col', name: 'Req 1',
      urlTemplate: 'https://example.test/1', settings: { timeoutMs: 5000 },
    });
    const req2 = RequestDefinitionSchema.parse({
      id: 'req-concurrent-2', workspaceId: 'ws', collectionId: 'col', name: 'Req 2',
      urlTemplate: 'https://example.test/2', settings: { timeoutMs: 5000 },
    });

    let resolveReq2!: (value: Awaited<ReturnType<typeof postpeckerApi.executeViaBackend>>) => void;
    const spy = vi.spyOn(postpeckerApi, 'executeViaBackend').mockImplementation((payload, signal) => {
      if (payload.request.id === req1.id) {
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
      }
      return new Promise((resolve) => {
        resolveReq2 = resolve;
      });
    });

    try {
      const p1 = executeRequestRun({ request: req1, executionMode: 'backend-runner', environmentVariables: [] });
      const p2 = executeRequestRun({ request: req2, executionMode: 'backend-runner', environmentVariables: [] });
      // Duplicate send on req1 while in-flight is ignored
      const dup = await executeRequestRun({ request: req1, executionMode: 'backend-runner', environmentVariables: [] });
      expect(dup).toBeNull();
      expect(useAppStore.getState().isSendingByRequestId[req1.id]).toBe(true);
      expect(useAppStore.getState().isSendingByRequestId[req2.id]).toBe(true);

      // Repeated cancel clicks on req1 do not affect req2
      expect(cancelRequestRun(req1.id)).toBe(true);
      expect(cancelRequestRun(req1.id)).toBe(true);
      const res1 = await p1;
      expect(res1?.status).toBe('cancelled');
      expect(res1?.error?.category).toBe('cancelled');
      expect(useAppStore.getState().isSendingByRequestId[req1.id]).toBe(false);
      expect(useAppStore.getState().isSendingByRequestId[req2.id]).toBe(true);

      resolveReq2({
        runId: 'run-2', requestId: req2.id, executionMode: 'backend-runner', status: 'completed',
        statusCode: 200, statusText: 'OK', headers: [], cookies: [], bodyText: 'ok', bodyBase64: null,
        contentType: 'text/plain', byteCount: 2, truncated: false,
        timings: { totalMs: 5, dnsMs: null, connectMs: null, tlsMs: null, ttfbMs: null, downloadMs: null },
        assertions: [], consoleOutput: [], error: null, startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(),
      });
      const res2 = await p2;
      expect(res2?.status).toBe('completed');
      expect(useAppStore.getState().isSendingByRequestId[req2.id]).toBe(false);

      // UI becomes usable again: req1 can be re-sent and transport errors are distinct
      spy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const netErr = await executeRequestRun({ request: req1, executionMode: 'backend-runner', environmentVariables: [] });
      expect(netErr?.status).toBe('failed');
      expect(netErr?.error?.category).toBe('transport');
      expect(useAppStore.getState().isSendingByRequestId[req1.id]).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it('builds multipart, binary, and raw bodies in browser-direct mode while preserving custom Content-Type', async () => {
    const captured: Array<{ headers: Headers; body: unknown }> = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      captured.push({ headers: new Headers(init?.headers), body: init?.body });
      return new Response('ok', { status: 200 });
    });

    try {
      const mpReq = RequestDefinitionSchema.parse({
        id: 'mp-1', workspaceId: 'ws', collectionId: 'col', name: 'MP', method: 'POST',
        urlTemplate: 'https://example.test/upload',
        body: {
          mode: 'multipart',
          entries: [
            { id: '1', fieldType: 'text', key: 'a', value: '1', enabled: true },
            { id: '2', fieldType: 'text', key: 'disabled', value: 'x', enabled: false },
            { id: '3', fieldType: 'file', key: 'f', fileName: 'test.bin', mimeType: 'application/octet-stream', contentBase64: 'AQID', enabled: true },
          ],
        },
      });
      await executeBrowserDirect(mpReq, [], new AbortController().signal);
      expect(captured[0]?.body).toBeInstanceOf(FormData);
      const fd = captured[0]?.body as FormData;
      expect(fd.get('a')).toBe('1');
      expect(fd.get('disabled')).toBeNull();
      expect(fd.get('f')).toBeInstanceOf(Blob);

      const binReq = RequestDefinitionSchema.parse({
        id: 'bin-1', workspaceId: 'ws', collectionId: 'col', name: 'BIN', method: 'POST',
        urlTemplate: 'https://example.test/bin',
        headers: [{ id: 'h1', key: 'Content-Type', value: 'application/vnd.custom', enabled: true }],
        body: { mode: 'binary', fileName: 'd.bin', mimeType: 'application/octet-stream', contentBase64: 'AQID' },
      });
      await executeBrowserDirect(binReq, [], new AbortController().signal);
      expect(captured[1]?.headers.get('Content-Type')).toBe('application/vnd.custom');
      expect(captured[1]?.body).toEqual(new Uint8Array([1, 2, 3]));
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('validates URL/method targets and preserves query order, encoding, and disabled rows in browser-direct', async () => {
    expect(validateRequestTarget('GET', '')).toBe('Request URL is required.');
    expect(validateRequestTarget('GET', 'ftp://example.test')).toContain('Unsupported URL protocol');
    expect(validateRequestTarget('BAD METHOD', 'https://example.test')).toContain('Invalid HTTP method');
    expect(validateRequestTarget('PURGE', '{{baseUrl}}/items?seed=1')).toBeNull();

    let requestedUrl = '';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      requestedUrl = String(url);
      return new Response('ok', { status: 200 });
    });
    try {
      const req = RequestDefinitionSchema.parse({
        id: 'url-1', workspaceId: 'ws', collectionId: 'col', name: 'URL',
        method: 'PURGE',
        urlTemplate: 'https://example.test/items?seed=1',
        queryParams: [
          { id: '1', key: 'q', value: 'hello world', enabled: true },
          { id: '2', key: 'q', value: 'two', enabled: true },
          { id: '3', key: 'skip', value: 'off', enabled: false },
        ],
      });
      await executeBrowserDirect(req, [], new AbortController().signal);
      expect(requestedUrl).toBe('https://example.test/items?seed=1&q=hello%20world&q=two');
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('formats pretty/raw JSON, flags invalid JSON, truncates large responses, and decodes binary responses', async () => {
    expect(formatResponseBody('{"a":1}', 'application/json', 'pretty')).toEqual({
      text: '{\n  "a": 1\n}',
      invalidJson: false,
      previewTruncated: false,
    });
    expect(formatResponseBody('{"a":1}', 'application/json', 'raw').text).toBe('{"a":1}');
    expect(formatResponseBody('{bad', 'application/json', 'pretty').invalidJson).toBe(true);

    const huge = 'x'.repeat(300_000);
    const truncated = formatResponseBody(huge, 'text/plain', 'raw', false);
    expect(truncated.previewTruncated).toBe(true);
    expect(truncated.text.length).toBe(250_000);
    expect(formatResponseBody(huge, 'text/plain', 'raw', true).text.length).toBe(300_000);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      }),
    );
    try {
      const req = RequestDefinitionSchema.parse({
        id: 'bin-res', workspaceId: 'ws', collectionId: 'col', name: 'Bin',
        urlTemplate: 'https://example.test/file.bin',
      });
      const res = await executeBrowserDirect(req, [], new AbortController().signal);
      expect(res.bodyText).toBeNull();
      expect(res.bodyBase64).toBe(btoa('\x89PNG'));
      expect(res.byteCount).toBe(4);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('detects unresolved and cyclic variables in browser-direct mode', async () => {
    const req = RequestDefinitionSchema.parse({
      id: 'var-err', workspaceId: 'ws', collectionId: 'col', name: 'Vars',
      urlTemplate: 'https://example.test/{{missing}}',
    });
    const unresolved = await executeBrowserDirect(req, [], new AbortController().signal);
    expect(unresolved.status).toBe('failed');
    expect(unresolved.error?.category).toBe('variable');
    expect(unresolved.error?.code).toBe('VARIABLE_UNRESOLVED');

    const cycleReq = RequestDefinitionSchema.parse({
      id: 'var-cycle', workspaceId: 'ws', collectionId: 'col', name: 'Cycle',
      urlTemplate: 'https://example.test/{{a}}',
    });
    const cyclic = await executeBrowserDirect(
      cycleReq,
      [
        { key: 'a', value: '{{b}}', enabled: true },
        { key: 'b', value: '{{a}}', enabled: true },
      ],
      new AbortController().signal,
    );
    expect(cyclic.status).toBe('failed');
    expect(cyclic.error?.category).toBe('variable');
    expect(cyclic.error?.code).toBe('VARIABLE_CYCLE');
  });

  it('queues offline sync operations and flushes applied items on reconnect while retaining conflicts', async () => {
    const wsId = 'ws-offline-test';
    enqueueOfflineOperation(wsId, {
      operationId: 'op-1',
      idempotencyKey: 'idem-1',
      entityType: 'request',
      entityId: 'req-1',
      action: 'upsert',
      baseRevision: 1,
      payload: { name: 'Updated' },
      timestamp: new Date().toISOString(),
    });
    enqueueOfflineOperation(wsId, {
      operationId: 'op-2',
      idempotencyKey: 'idem-2',
      entityType: 'request',
      entityId: 'req-2',
      action: 'upsert',
      baseRevision: 1,
      payload: { name: 'Conflicting' },
      timestamp: new Date().toISOString(),
    });
    expect(loadOfflineQueue(wsId)).toHaveLength(2);

    const flushed = await flushOfflineQueue(wsId, async () => ({
      applied: ['op-1'],
      conflicts: [{ entityId: 'req-2', serverVersion: 2 }],
    }));
    expect(flushed.flushed).toBe(1);
    expect(flushed.conflicts).toHaveLength(1);
    expect(loadOfflineQueue(wsId).map((o) => o.operationId)).toEqual(['op-2']);
  });

  it('extracts/applies :pathVar segments and beautifies JSON bodies (P2-09)', () => {
    expect(extractPathVariables('https://api.example.test:8443/orgs/:orgId/users/:userId?active=true')).toEqual([
      'orgId',
      'userId',
    ]);
    expect(
      applyPathVariables('https://api.example.test:8443/orgs/:orgId/users/:userId?active=true', {
        orgId: 'acme',
        userId: 'u 42',
      }),
    ).toBe('https://api.example.test:8443/orgs/acme/users/u%2042?active=true');
    expect(beautifyJson('{"a":1,"b":[2,3]}')).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
    expect(() => beautifyJson('{invalid')).toThrow();

    const varReq = RequestDefinitionSchema.parse({
      id: 'vars-1',
      workspaceId: 'ws',
      collectionId: 'col',
      name: 'Vars',
      urlTemplate: '{{baseUrl}}/users/{{userId}}',
      headers: [{ id: 'h1', key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
      body: { mode: 'raw', language: 'json', raw: '{"org":"{{orgId}}","ts":"{{$timestamp}}"}' },
    });
    expect(extractTemplateVariables(varReq)).toEqual(['baseUrl', 'userId', 'token', 'orgId']);

    const urlPreview = resolveUrlPreview(
      '{{base_url}}/api/v1/distyl/login/:tenantId',
      [{ id: 'e1', key: 'base_url', value: 'https://api.distyl.example', enabled: true, isSecret: false }],
      [{ id: 'c1', key: 'base_url', value: 'https://fallback.example', enabled: true, isSecret: false }],
      { tenantId: 'acme' },
    );
    expect(urlPreview.resolvedUrl).toBe('https://api.distyl.example/api/v1/distyl/login/acme');
    expect(urlPreview.usedUrlVars).toEqual([
      { key: 'base_url', value: 'https://api.distyl.example', scope: 'Environment', isSecret: false },
    ]);

    const curlSnippet = generateCodeSnippet('curl', varReq, 'https://api.distyl.example/users/42');
    expect(curlSnippet).toContain('curl -X GET "https://api.distyl.example/users/42"');
    expect(curlSnippet).toContain('-H "Authorization: Bearer {{token}}"');

    const pmTests = generatePmTestsFromResponse(200, '{"id": 1, "name": "Ada"}');
    expect(pmTests).toContain('pm.response.to.have.status(200)');
    expect(pmTests).toContain('tv4.validate(pm.response.json(), schema)');

    const sampleJson = '{"id": 1, "name": "Ada", "active": true}';
    expect(generateTypesFromJson(sampleJson, 'typescript')).toContain('export interface ResponseRoot');
    expect(generateTypesFromJson(sampleJson, 'zod')).toContain('z.object(');
    expect(generateTypesFromJson(sampleJson, 'pydantic')).toContain('class ResponseModel(BaseModel):');
    expect(generateTypesFromJson(sampleJson, 'go')).toContain('type ResponseRoot struct');
  });

  it('switches between features, help, and faq info pages from store state', () => {
    const store = useAppStore.getState();
    expect(store.infoPage).toBeNull();
    store.setInfoPage('features');
    expect(useAppStore.getState().infoPage).toBe('features');
    store.setInfoPage('help');
    expect(useAppStore.getState().infoPage).toBe('help');
    store.setInfoPage('faq');
    expect(useAppStore.getState().infoPage).toBe('faq');
    store.setInfoPage(null);
    expect(useAppStore.getState().infoPage).toBeNull();

    expect(FEATURES_SECTIONS.length).toBeGreaterThanOrEqual(4);
    expect(HELP_GUIDES.length).toBeGreaterThanOrEqual(4);
    expect(FAQ_ITEMS.length).toBeGreaterThanOrEqual(5);
    expect(LANDING_HIGHLIGHTS).toEqual(expect.arrayContaining([expect.objectContaining({ href: '/email-testing' })]));
  });

  it('opens typed-name confirmation and prompt modals via DialogModal store', async () => {
    const deletePromise = uiConfirmWithTypedName({
      title: 'Delete Collection',
      message: 'Type collection name to confirm',
      expectedName: 'Payments API',
    });
    const activeDelete = useDialogStore.getState().active;
    expect(activeDelete?.kind).toBe('type-confirm');
    if (activeDelete?.kind === 'type-confirm') {
      expect(activeDelete.expectedName).toBe('Payments API');
      useDialogStore.getState().close();
      activeDelete.resolve(true);
    }
    expect(await deletePromise).toBe(true);

    const promptPromise = uiPrompt('Rename collection', { defaultValue: 'Old' });
    const activePrompt = useDialogStore.getState().active;
    expect(activePrompt?.kind).toBe('prompt');
    if (activePrompt?.kind === 'prompt') {
      useDialogStore.getState().close();
      activePrompt.resolve('New Name');
    }
    expect(await promptPromise).toBe('New Name');
  });

  it('supports P6 codegen redaction/multi-lang, contract validation, and JSONPath promotion', () => {
    const reqWithAuth = RequestDefinitionSchema.parse({
      id: 'p6-req',
      workspaceId: 'ws',
      collectionId: 'col',
      name: 'Create Order',
      method: 'POST',
      urlTemplate: 'https://api.example.com/orders',
      queryParams: [{ id: 'q1', key: 'dryRun', value: 'true', enabled: true }],
      auth: { type: 'bearer', token: '{{apiSecret}}' },
      body: { mode: 'urlencoded', entries: [{ id: 'u1', key: 'item', value: 'book', enabled: true }] },
    });
    const envVars = [{ id: 'e1', key: 'apiSecret', value: 'super_secret_123', enabled: true, isSecret: true }];
    const redactedCurl = generateCodeSnippet('curl', reqWithAuth, 'https://api.example.com/orders', {
      envVars,
      includeSecrets: false,
    });
    expect(redactedCurl).toContain('dryRun=true');
    expect(redactedCurl).toContain('Authorization: Bearer ••••••');
    expect(redactedCurl).not.toContain('super_secret_123');

    const revealedGo = generateCodeSnippet('go', reqWithAuth, 'https://api.example.com/orders', {
      envVars,
      includeSecrets: true,
    });
    expect(revealedGo).toContain('super_secret_123');
    expect(revealedGo).toContain('http.NewRequest("POST"');

    const contractPass = validateResponseContract(
      { statusCode: 200, contentType: 'application/json', bodyText: '{"id":42,"name":"Book"}' },
      {
        expectedStatus: 200,
        expectedContentType: 'application/json',
        schemaJson: '{"type":"object","required":["id"],"properties":{"id":{"type":"integer"}}}',
      },
    );
    expect(contractPass.status).toBe('passed');

    const contractFail = validateResponseContract(
      { statusCode: 404, contentType: 'text/plain', bodyText: '{"id":"bad"}' },
      {
        expectedStatus: 200,
        expectedContentType: 'application/json',
        schemaJson: '{"type":"object","required":["id"],"properties":{"id":{"type":"integer"}}}',
      },
    );
    expect(contractFail.status).toBe('failed');
    expect(contractFail.issues.length).toBeGreaterThanOrEqual(3);

    expect(extractJsonPathValue({ data: { items: [{ token: 'abc' }] } }, 'data.items[0].token')).toEqual({
      found: true,
      value: 'abc',
    });
    expect(extractJsonPathValue({ data: {} }, 'data.missing')).toEqual({ found: false, value: undefined });
  });

  it('cycles light, dark, and system theme preferences in store state', () => {
    const store = useAppStore.getState();
    store.setTheme('light');
    expect(useAppStore.getState().themePreference).toBe('light');
    expect(useAppStore.getState().theme).toBe('light');

    store.toggleTheme();
    expect(useAppStore.getState().themePreference).toBe('dark');
    expect(useAppStore.getState().theme).toBe('dark');

    store.toggleTheme();
    expect(useAppStore.getState().themePreference).toBe('system');
  });

  it('resolves the system theme from the device preference', () => {
    try {
      for (const dark of [false, true]) {
        vi.stubGlobal('window', { matchMedia: () => ({ matches: dark }) });
        useAppStore.getState().setTheme('system');
        expect(useAppStore.getState().theme).toBe(dark ? 'dark' : 'light');
      }
    } finally {
      vi.unstubAllGlobals();
      useAppStore.getState().setTheme('system');
    }
  });

  it('retains open tabs belonging to the resolved workspace on setActiveWorkspaceId', () => {
    const store = useAppStore.getState();
    const req = RequestDefinitionSchema.parse({
      id: 'persist-tab-1',
      workspaceId: 'ws-persist',
      collectionId: 'col-1',
      name: 'Persisted Request',
      method: 'GET',
      urlTemplate: 'https://api.example.com/health',
    });
    store.openRequestTab(req);
    store.setActiveWorkspaceId('ws-persist');
    expect(useAppStore.getState().openTabs.some((t) => t.id === 'persist-tab-1')).toBe(true);
    expect(useAppStore.getState().activeTabId).toBe('persist-tab-1');
  });

  it('parses bulk .env and JSON environment variables cleanly', () => {
    const envParsed = parseBulkVariablesInput(
      '# comment\nexport baseUrl="https://api.silkkite.com"\napiKey=secret-123\nemptyVar=\n',
    );
    expect(envParsed).toEqual([
      { key: 'baseUrl', value: 'https://api.silkkite.com' },
      { key: 'apiKey', value: 'secret-123' },
      { key: 'emptyVar', value: '' },
    ]);

    const jsonParsed = parseBulkVariablesInput('{"token":"abc","port":8080}');
    expect(jsonParsed).toEqual([
      { key: 'token', value: 'abc' },
      { key: 'port', value: '8080' },
    ]);
  });
});
