import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildClientCrashReport, reportClientCrash } from './crash-reporter.js';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('limited browser crash diagnostics', () => {
  it('drops messages, origins, query strings and private routes', () => {
    const error = new TypeError('Authorization: Bearer secret-password');
    error.stack = 'TypeError: secret-password\n at render (https://silkkite.arogio.com/assets/App-abc.js:45:9)\n at private (https://user:password@example.com/token.js?token=secret:2:3)';
    const report = buildClientCrashReport(error, '/docs/private-share-token');
    expect(report).toEqual({ errorName: 'TypeError', location: '/docs/:token', frames: ['App-abc.js:45:9'] });
    expect(JSON.stringify(report)).not.toMatch(/password|secret|private-share|Bearer/);
    expect(buildClientCrashReport('secret-string', '/unknown/private').location).toBe('/other');
  });
  it('deduplicates the same error and ignores report delivery failures', async () => {
    vi.stubGlobal('window', { location: { pathname: '/home' } });
    const send = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', send);
    const error = new Error('private-data');
    expect(() => { reportClientCrash(error); reportClientCrash(error); }).not.toThrow();
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toContain('/crash-reports');
    expect(init.body).not.toContain('private-data');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });
});
