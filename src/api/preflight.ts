import type { RequestDefinition, VariableEntry } from '../contracts/index.js';
type Mode = 'browser-direct' | 'backend-runner' | 'local-agent';
type Issue = { code: string; level: 'error' | 'warning'; message: string };
export function inspectRequestPreflight(request: RequestDefinition, scopes: Record<'environment' | 'collection' | 'global', VariableEntry[]>, mode: Mode) {
  const issues: Issue[] = [], seen = new Set<string>(), variables = new Map<string, VariableEntry>();
  for (const list of [scopes.global, scopes.collection, scopes.environment]) for (const item of list) if (item.enabled) variables.set(item.key, item);
  const add = (code: string, level: Issue['level'], message: string, key = code) => { if (!seen.has(key)) { seen.add(key); issues.push({ code, level, message }); } };
  const resolve = (text: string, safe: boolean, stack: string[] = []): string => text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, raw: string) => {
    const key = raw.trim(); if (key.startsWith('$')) return match;
    const entry = variables.get(key);
    if (!entry) { add('missing-variable', 'warning', `Variable "${key}" has no enabled value. A pre-request script may supply it.`, key); return match; }
    if (stack.includes(key) || stack.length >= 20) { add('variable-cycle', 'warning', 'Variables contain a circular reference or exceed the nesting limit.'); return safe ? '[REDACTED]' : match; }
    return safe && entry.isSecret ? '[REDACTED]' : resolve(entry.localOverride || entry.value, safe, [...stack, key]);
  });
  const visit = (value: unknown): void => { if (typeof value === 'string') resolve(value, false); else if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === 'object') Object.values(value).forEach(visit); };
  visit(request.headers.filter(item => item.enabled)); visit(request.queryParams.filter(item => item.enabled)); visit(request.body); visit(request.auth);
  const actual = resolve(request.urlTemplate, false);
  const sensitive = /token|secret|password|passwd|api.?key|authorization|credential|signature|jwt|auth|^key$/i;
  let resolvedUrl = resolve(request.urlTemplate, true).replace(/(\/\/)[^/?#]*@/g, '$1[REDACTED]@').replace(/([?&]([^=&#]+)=)[^&#]*/g, (match, prefix: string, key: string) => { try { return sensitive.test(decodeURIComponent(key)) ? `${prefix}[REDACTED]` : match; } catch { return `${prefix}[REDACTED]`; } }).replace(/#.*/, '#[REDACTED]');
  try { const url = new URL(resolvedUrl); url.username = ''; url.password = ''; for (const key of [...url.searchParams.keys()]) if (sensitive.test(key)) url.searchParams.set(key, '[REDACTED]'); resolvedUrl = url.toString(); } catch { /* A masked or unresolved hostname may not parse. */ }
  try {
    const url = new URL(actual);
    if (!['http:', 'https:'].includes(url.protocol)) add('unsupported-protocol', 'error', 'Use an HTTP or HTTPS URL.');
    if (url.username || url.password) add('url-credentials', 'error', 'Remove credentials from the URL and use request authentication.');
    const local = url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || /^127\./.test(url.hostname) || url.hostname === '[::1]' || url.hostname === '0.0.0.0';
    if (local && mode === 'backend-runner') add('localhost-backend', 'warning', 'A hosted runner cannot reach your computer’s localhost. Select Local Agent and pair it with this site, or use Browser Direct with CORS configured.');
  } catch { if (!actual.includes('{{')) add('invalid-url', 'error', 'Enter a valid absolute HTTP or HTTPS URL.'); }
  if (mode === 'browser-direct' && !request.settings.verifyTls) add('browser-tls', 'warning', 'Browser Direct always checks HTTPS certificates. Use Local Agent to apply the request’s TLS verification setting.');
  if (mode === 'browser-direct' && (request.scripts.preRequest.code.trim() || request.scripts.postResponse.code.trim())) add('browser-scripts', 'warning', 'Browser Direct does not run request scripts. Use Local Agent or Backend Runner to run scripts and their assertions.');
  return { resolvedUrl, issues };
}
