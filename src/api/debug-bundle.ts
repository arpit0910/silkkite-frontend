import type { RunResult } from '../contracts/index.js';

/** Deliberate allowlist: bodies, URLs, headers, cookies, console and assertion errors may contain credentials. */
export function buildDebugBundle(result: RunResult) {
  return {
    schemaVersion: 'silkkite-debug/v1',
    exportedAt: new Date().toISOString(),
    run: {
      executionMode: result.executionMode, status: result.status, statusCode: result.statusCode,
      byteCount: result.byteCount, truncated: result.truncated,
      timings: { totalMs: result.timings.totalMs, dnsMs: result.timings.dnsMs, connectMs: result.timings.connectMs, tlsMs: result.timings.tlsMs, ttfbMs: result.timings.ttfbMs, downloadMs: result.timings.downloadMs },
      startedAt: result.startedAt, finishedAt: result.finishedAt,
      assertionSummary: { total: result.assertions.length, passed: result.assertions.filter((a) => a.passed).length, failed: result.assertions.filter((a) => !a.passed).length },
    },
    omitted: ['request URL and identifiers', 'request and response headers', 'bodies', 'cookies', 'console', 'assertion text', 'error messages'],
  };
}
