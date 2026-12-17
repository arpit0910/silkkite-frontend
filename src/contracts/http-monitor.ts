/** Endpoint payload shared with backend services/http-monitor.ts. Secrets are write-only. */
export interface HttpMonitorInput {
  kind: 'website' | 'api'; url: string; method: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers: Array<{ key: string; value: string }>; body: string; bearerToken: string;
  expectedStatus: number; maxResponseMs: number; keyword: string; jsonPointer: string; expectedJson: string;
  expectedHeader: string; expectedHeaderValue: string; acknowledgeSideEffects: boolean;
}
