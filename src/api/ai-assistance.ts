import type { RequestDefinition, RunResult } from '../contracts/index.js';
import type { postpeckerApi } from './client.js';

type Diagnostics = NonNullable<Parameters<typeof postpeckerApi.aiGenerate>[0]['diagnostics']>;
export function buildAiDiagnostics(request: RequestDefinition, result: RunResult, previousSuccess?: Diagnostics['previousSuccess']): Diagnostics {
  let localTarget = false;
  try { const host = new URL(result.redactedRequest?.url || request.urlTemplate).hostname; localTarget = host === 'localhost' || host.endsWith('.localhost') || host === '[::1]' || /^127\./.test(host); } catch { /* No URL values are sent. */ }
  return {
    ...(previousSuccess ? { previousSuccess: { statusCode: previousSuccess.statusCode, totalMs: previousSuccess.totalMs, byteCount: previousSuccess.byteCount, executionMode: previousSuccess.executionMode } } : {}),
    method: /^[A-Z]{1,20}$/.test(request.method) ? request.method : 'CUSTOM', executionMode: result.executionMode,
    statusCode: result.statusCode && result.statusCode >= 100 && result.statusCode <= 599 ? result.statusCode : null,
    errorCode: /^[A-Z0-9_:-]{1,100}$/.test(result.error?.code || '') ? result.error!.code : undefined,
    errorCategory: /^[a-z_]{1,60}$/.test(result.error?.category || '') ? result.error!.category : undefined,
    localTarget, hasAuth: request.auth.type !== 'none', verifyTls: request.settings.verifyTls, timeoutMs: request.settings.timeoutMs,
    totalMs: Number.isFinite(result.timings.totalMs) ? Math.max(0, Math.min(86_400_000, result.timings.totalMs)) : 0,
    failedAssertions: Math.min(100_000, result.assertions.filter(item => !item.passed).length),
  };
}
