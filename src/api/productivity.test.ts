import { describe, expect, it } from 'vitest';
import type { RunResult } from '../contracts/index.js';
import { buildRegressionScript } from './regression.js';
import { buildDebugBundle } from './debug-bundle.js';

describe('regression assertions and shareable debug summaries', () => {
  it('uses explicitly chosen expectations, escapes code and rejects invalid paths/status codes', () => {
    const script = buildRegressionScript({ name: 'Regression "quoted"', status: 200, path: 'data.status', expected: 'confirmed' });
    expect(script).toContain('to.have.status(200)');
    expect(script).toContain('to.deep.equal(JSON.parse(');
    expect(script).toContain('Object.prototype.hasOwnProperty.call');
    expect(script).toContain('Regression \\"quoted\\"'.replaceAll('\\\\', '\\'));
    expect(() => buildRegressionScript({ name: 'x', status: 999 })).toThrow();
    expect(() => buildRegressionScript({ name: 'x', status: 200, path: '__proto__.secret' })).toThrow();
    expect(buildRegressionScript({ name: 'Numeric', status: 201, path: 'count', expected: '42' })).toContain('JSON.parse("42")');
  });
  it('executes generated assertions without interpreting expected strings as code', () => {
    const expected = '"); throw new Error("injected"); //';
    const script = buildRegressionScript({ name: 'Regression', status: 200, path: 'data.status', expected });
    const pm = {
      test: (_name: string, run: () => void) => run(),
      response: { to: { have: { status: (status: number) => expect(status).toBe(200) } }, json: () => ({ data: { status: expected } }) },
      expect: (value: unknown) => ({ to: { be: { get true() { expect(value).toBe(true); return true; } }, deep: { equal: (other: unknown) => expect(value).toEqual(other) } } }),
    };
    new Function('pm', script)(pm);
  });
  it('exports diagnostic measurements while omitting all free-text fields and identifiers', () => {
    const result = { status: 'failed', statusCode: 500, executionMode: 'backend-runner', byteCount: 42, truncated: false, timings: { totalMs: 120, futureTraceToken: 'secret-sentinel' }, startedAt: 'start', finishedAt: 'end', assertions: [{ name: 'secret-sentinel', passed: false, error: 'secret-sentinel' }], runId: 'secret-sentinel', requestId: 'secret-sentinel', headers: [{ name: 'Authorization', value: 'secret-sentinel' }], bodyText: 'secret-sentinel', redactedRequest: { url: 'https://secret-sentinel' }, consoleOutput: ['secret-sentinel'], error: { message: 'secret-sentinel' } } as unknown as RunResult;
    const bundle = buildDebugBundle(result);
    expect(JSON.stringify(bundle)).not.toContain('secret-sentinel');
    expect(bundle.run.assertionSummary).toEqual({ total: 1, passed: 0, failed: 1 });
    expect(bundle.run.statusCode).toBe(500);
  });
});
