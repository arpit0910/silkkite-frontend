const ERROR_NAMES = new Set(['Error', 'TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'URIError', 'AggregateError']);
const PAGES = new Set(['/home', '/admin', '/', '/features', '/help', '/faq', '/api-security-testing', '/api-load-testing', '/api-mocking']);

export function buildClientCrashReport(error: unknown, pathname: string) {
  const errorName = error instanceof Error && ERROR_NAMES.has(error.name) ? error.name : 'Error';
  const frames = error instanceof Error ? (error.stack || '').split('\n').slice(1).flatMap(line => {
    const match = /(?:[/\\])([A-Za-z0-9_.-]{1,120}\.(?:[cm]?js|tsx?|jsx)):(\d{1,7}):(\d{1,5})(?:[)\s]|$)/.exec(line);
    return match ? [`${match[1]}:${match[2]}:${match[3]}`] : [];
  }).slice(0, 10) : [];
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const releaseId = /^[A-Za-z0-9._-]{1,100}$/.test(import.meta.env.VITE_RELEASE_ID || '') ? import.meta.env.VITE_RELEASE_ID : undefined;
  return { ...(releaseId ? { releaseId } : {}), errorName, location: cleanPath.startsWith('/docs/') ? '/docs/:token' : PAGES.has(cleanPath) ? cleanPath : '/other', frames };
}

const reportedErrors = new WeakSet<object>();
let reportsSent = 0;
export function reportClientCrash(error: unknown) {
  if (reportsSent >= 10 || (typeof error === 'object' && error !== null && reportedErrors.has(error))) return;
  if (typeof error === 'object' && error !== null) reportedErrors.add(error);
  reportsSent++;
  try {
    void fetch(`${import.meta.env.VITE_API_BASE_URL || '/api/v1'}/crash-reports`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify(buildClientCrashReport(error, window.location.pathname)),
    }).catch(() => { /* Report delivery must never cause another application error. */ });
  } catch { /* Browsers may reject keepalive requests during shutdown. */ }
}

export function installCrashReporting() {
  window.addEventListener('error', event => { if (event.error) reportClientCrash(event.error); });
  window.addEventListener('unhandledrejection', event => reportClientCrash(event.reason));
}
