import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RunResult } from '../contracts/index.js';
import { RequestDefinitionSchema } from '../contracts/index.js';
import { ApiClientError, postpeckerApi } from '../api/client.js';
import { executeRequestRun } from '../api/runner.js';
import { useAppStore } from '../store/useAppStore.js';
import { getRequestErrorGuidance, HttpResponseNotice, RequestErrorState } from './RequestErrorState.js';

const result: RunResult = {
  runId: 'error-preview', requestId: 'error-request', executionMode: 'backend-runner', status: 'failed',
  statusCode: null, statusText: '', headers: [], cookies: [], bodyText: null, bodyBase64: null, contentType: null,
  byteCount: 0, truncated: false, timings: { totalMs: 1, dnsMs: null, connectMs: null, tlsMs: null, ttfbMs: null, downloadMs: null },
  assertions: [], consoleOutput: [], error: { category: 'policy_blocked', code: 'SSRF_BLOCKED_IP', message: 'Target IP "127.0.0.1" is blocked by egress policy' },
  startedAt: '', finishedAt: '',
};
const originalMode = useAppStore.getState().executionMode;
afterEach(() => { useAppStore.setState({ executionMode: originalMode }); vi.restoreAllMocks(); });

describe('request error recovery', () => {
  it.each(['http://127.0.0.1:3000', 'http://localhost:3000', 'http://[::1]:3000'])('explains loopback targets and offers an explicit mode switch for %s', (url) => {
    useAppStore.setState({ executionMode: 'backend-runner' });
    const html = renderToStaticMarkup(<RequestErrorState result={result} targetUrl={url} />);
    expect(html).toContain('Choose a connection to your local API');
    expect(html).toContain('Use Browser Direct');
    expect(html).toContain('CORS');
    expect(html).toContain('Technical details');
    expect(html).toContain('SSRF_BLOCKED_IP');
    expect(useAppStore.getState().executionMode).toBe('backend-runner');
  });
  it('uses the resolved URL when the request template contains variables', () => {
    const html = renderToStaticMarkup(<RequestErrorState result={{ ...result, redactedRequest: { method: 'GET', url: 'http://localhost:3000', headers: [] } }} targetUrl="{{baseUrl}}" />);
    expect(html).toContain('Choose a connection to your local API');
  });
  it('keeps policy restrictions clear for other targets', () => {
    const guidance = getRequestErrorGuidance(result.error!, 'http://169.254.169.254/latest/meta-data', 'https://silkkite.arogio.com');
    expect(guidance.suggestBrowserDirect).toBe(false);
    expect(guidance.title).toContain('network policy');
  });
  it.each([
    ['transport', 'LOCAL_AGENT_UNAVAILABLE', 'local agent'],
    ['policy_blocked', 'LOCAL_AGENT_TARGET_BLOCKED', 'not allowed'],
    ['transport', 'BACKEND_UNREACHABLE', 'backend'],
    ['transport', 'BROWSER_FETCH_CORS_OR_NETWORK', 'Your browser could not reach'],
    ['timeout', 'TIMEOUT', 'timed out'], ['dns', 'ENOTFOUND', 'hostname'],
    ['tls', 'CERT_HAS_EXPIRED', 'secure connection'], ['variable', 'VARIABLE_UNRESOLVED', 'variable'],
    ['redirect', 'MAX_REDIRECTS_EXCEEDED', 'redirected'], ['script', 'SCRIPT_FAILED', 'script'],
    ['transport', 'ECONNREFUSED', 'refused'], ['transport', 'UNKNOWN_CODE', 'could not be completed'],
    ['transport', 'BACKEND_HTTP_401', 'Sign in'], ['transport', 'BACKEND_HTTP_403', 'permission'],
    ['transport', 'BACKEND_HTTP_429', 'too many'], ['transport', 'BACKEND_HTTP_503', 'could not start'],
  ])('gives recovery guidance for %s / %s', (category, code, title) => {
    const guidance = getRequestErrorGuidance({ category, code, message: 'test' }, 'https://api.example.com', 'https://silkkite.arogio.com');
    expect(guidance.title).toContain(title);
    expect(guidance.steps.length).toBeGreaterThan(0);
  });
  it('shows cancellation as a status and safely renders technical details', () => {
    const html = renderToStaticMarkup(<RequestErrorState result={{ ...result, error: { category: 'cancelled', code: 'ABORTED', message: '<script>attack</script>' } }} targetUrl="" />);
    expect(html).toContain('role="status"');
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('<script>');
  });
  it('distinguishes an API HTTP response from a runner failure', () => {
    const html = renderToStaticMarkup(<HttpResponseNotice status={401} />);
    expect(html).toContain('The API returned HTTP 401');
    expect(html).toContain('Auth tab');
    expect(html).not.toContain('Sign in');
  });
  it('preserves a backend HTTP failure so it gets the right recovery guidance', async () => {
    vi.spyOn(postpeckerApi, 'executeViaBackend').mockRejectedValue(new ApiClientError(403, 'Insufficient role'));
    const request = RequestDefinitionSchema.parse({ id: 'runner-error-test', workspaceId: 'ws', collectionId: 'col', name: 'Test', urlTemplate: 'https://api.example.com' });
    const run = await executeRequestRun({ request, executionMode: 'backend-runner', environmentVariables: [] });
    expect(run?.error?.code).toBe('BACKEND_HTTP_403');
    expect(run?.error?.message).toBe('Insufficient role');
  });
});
