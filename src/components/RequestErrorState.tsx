import type { RunResult } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
import { Badge, Button } from '../ui/index.js';

type RequestError = NonNullable<RunResult['error']>;

export function getRequestErrorGuidance(error: RequestError, targetUrl: string, origin: string) {
  let localTarget = false;
  try {
    const host = new URL(targetUrl).hostname;
    localTarget = host === 'localhost' || host.endsWith('.localhost') || host === '[::1]' || /^127\./.test(host);
  } catch { /* Unresolved variables and invalid URLs have their own recovery guidance. */ }

  if (error.code === 'LOCAL_AGENT_UNAVAILABLE' || error.code === 'LOCAL_AGENT_TARGET_BLOCKED') return {
    title: error.code === 'LOCAL_AGENT_TARGET_BLOCKED' ? 'This host is not allowed by your local agent' : 'Your local agent could not complete the request',
    description: 'Local Agent runs on your computer and can reach the development APIs you explicitly allow.',
    steps: [
      'Open Connection details, select Local Agent, and pair using the address and token printed in the agent terminal.',
      `Add ${origin} to LOCAL_AGENT_ALLOWED_ORIGINS and your API hostname to LOCAL_AGENT_ALLOWED_TARGETS, then restart and pair again.`,
      'Make sure your API is running. Allow browser local-network access if prompted.',
    ],
  };
  if (error.code === 'BACKEND_UNREACHABLE') return {
    title: 'SilkKite cannot reach its backend',
    description: 'The request could not reach the SilkKite service. Your target API has not been called.',
    steps: ['Start the backend service. In local development, check VITE_BACKEND_PROXY_TARGET and the backend port.', 'Check your connection and API address, then send again.'],
  };
  if (error.code === 'SSRF_BLOCKED_IP' || error.code === 'SSRF_BLOCKED_DNS') {
    return {
      title: localTarget ? 'Choose a connection to your local API' : 'This target is blocked by the runner’s network policy',
      description: localTarget
        ? 'Backend Runner sends from the SilkKite server. There, localhost and 127.0.0.1 refer to the server, not your computer.'
        : 'Backend Runner restricts private and internal network addresses to protect the server.',
      steps: localTarget ? [
        'Use a paired Local Agent to call your API without browser CORS restrictions, or select Use Browser Direct.',
        `Allow ${origin} in your local API’s CORS settings, including the methods and headers your request uses.`,
        'If your browser asks for local-network access, allow it for this site. Make sure your API is running.',
      ] : [
        'Check the resolved request URL and active environment. Use a publicly reachable API address for Backend Runner.',
        'For an API on your own machine, use Browser Direct with the API’s CORS settings and browser local-network permission configured.',
      ],
      suggestBrowserDirect: localTarget,
    };
  }
  if (error.code === 'BROWSER_FETCH_CORS_OR_NETWORK') return {
    title: 'Your browser could not reach the API',
    description: 'Browsers do not report whether this was caused by CORS, local-network permissions, TLS, or a connection failure.',
    steps: [
      'Make sure the API is running and the URL and port are correct.',
      'For a local API, use a paired Local Agent to avoid browser CORS restrictions.',
      `Allow ${origin} in the API’s CORS settings. Check preflight OPTIONS requests and allow the requested methods and headers.`,
      'Check your browser’s Network panel for TLS, mixed-content, or local-network permission errors. Allow local-network access if prompted.',
      'For a public API, Backend Runner can avoid browser CORS restrictions. A hosted runner cannot reach your computer’s localhost.',
    ],
  };
  if (error.code.startsWith('BACKEND_HTTP_')) {
    const status = Number(error.code.slice('BACKEND_HTTP_'.length));
    return {
      title: status === 401 ? 'Sign in to run this request' : status === 403 ? 'You do not have permission to run this request' : status === 429 ? 'The runner is receiving too many requests' : 'SilkKite could not start the request',
      description: `The SilkKite backend returned HTTP ${status}. This is a runner response, not a response from your target API.`,
      steps: status === 401 ? ['Sign in again, then press Send. Your request is still open.']
        : status === 403 ? ['Ask your team administrator for permission to execute requests in this workspace.']
        : status === 429 ? ['Wait before sending again. Check the technical details for any retry guidance.']
        : ['Review the technical details. Check your request and workspace access; if the service is unavailable, try again later.'],
      suggestSignIn: status === 401,
    };
  }
  if (error.category === 'timeout') return {
    title: 'The request timed out', description: 'The API did not finish responding within the request’s time limit.',
    steps: ['Check that the API is reachable. If it needs more time, increase Timeout in the request settings, then send again.'],
  };
  if (error.category === 'cancelled') return {
    title: 'Request cancelled', description: 'This run was stopped. You can edit the request or press Send to run it again.', steps: [],
  };
  if (error.category === 'dns') return {
    title: 'The API hostname could not be found', description: 'The runner could not resolve the hostname to an IP address.',
    steps: ['Check the hostname and environment variables. Confirm that the hostname is reachable from the selected execution mode.'],
  };
  if (error.category === 'tls') return {
    title: 'A secure connection could not be established', description: 'The API’s TLS certificate or connection could not be verified.',
    steps: ['Check the certificate’s hostname, expiry, and trust chain. For a local HTTPS API, install and trust its development certificate.', 'For an API you control with a self-signed development certificate, Local Agent can apply the Verify TLS setting in request settings. Browser Direct always enforces the browser’s certificate checks.'],
  };
  if (error.category === 'variable') return {
    title: 'A request variable needs attention', description: 'The request contains an unresolved variable or a circular variable reference.',
    steps: ['Select the correct environment and check that referenced variables are enabled and have values. Remove any circular references, then send again.'],
  };
  if (error.category === 'redirect') return {
    title: 'The API redirected too many times', description: 'The request stopped after reaching its redirect limit.',
    steps: ['Check for a redirect loop and verify the URL. Adjust Follow redirects or Max redirects in the request settings if needed.'],
  };
  if (error.category === 'script' || error.category === 'script_security') return {
    title: 'A request script could not complete', description: 'A pre-request or post-response script failed or was blocked.',
    steps: ['Review the script and its permissions. Check the Console and technical details, correct the script, then send again.'],
  };
  if (error.category === 'policy_blocked' || error.category === 'validation') return {
    title: 'The request needs a configuration change', description: 'The request URL or settings were rejected before execution could complete.',
    steps: ['Check the technical details below, then correct the URL, protocol, credentials, or request settings before sending again.'],
  };
  if (error.code === 'ECONNREFUSED') return {
    title: 'The API refused the connection', description: 'No service accepted the connection at the requested address and port.',
    steps: ['Make sure the API is running on the correct port. For an API on your computer, use Browser Direct or a runner on the same machine.'],
  };
  return {
    title: 'The request could not be completed', description: 'A connection or execution error interrupted this run.',
    steps: ['Check the API URL, connection, and selected execution mode. Review the technical details below before sending again.'],
  };
}

export function RequestErrorState({ result, targetUrl }: { result: RunResult; targetUrl: string }) {
  const executionMode = useAppStore((state) => state.executionMode);
  const setExecutionMode = useAppStore((state) => state.setExecutionMode);
  if (!result.error) return null;
  const error = result.error;
  const cancelled = error.category === 'cancelled';
  const origin = typeof window === 'undefined' ? 'this SilkKite site’s origin' : window.location.origin;
  const guidance = getRequestErrorGuidance(error, result.redactedRequest?.url || targetUrl, origin);
  return (
    <div role={cancelled ? 'status' : 'alert'} className="mx-auto max-w-2xl space-y-3 p-2 text-sm text-[var(--pp-text)] sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={cancelled ? 'neutral' : 'warning'}>{cancelled ? 'Cancelled' : 'Request unsuccessful'}</Badge>
        <span className="text-xs text-[var(--pp-text-muted)]">{result.executionMode === 'local-agent' ? 'Local Agent' : result.executionMode === 'browser-direct' ? 'Browser Direct' : 'Backend Runner'}</span>
      </div>
      <h3 className="m-0 text-base font-semibold">{guidance.title}</h3>
      <p className="m-0 leading-relaxed text-[var(--pp-text-muted)]">{guidance.description}</p>
      {guidance.suggestBrowserDirect ? (
        executionMode === 'browser-direct'
          ? <p role="status" className="m-0 font-medium">Browser Direct is selected. Press Send when you’re ready.</p>
          : <Button variant="primary" onClick={() => setExecutionMode('browser-direct')}>Use Browser Direct</Button>
      ) : null}
      {guidance.steps.length > 0 ? (
        <ol className="list-decimal space-y-2 pl-5 leading-relaxed text-[var(--pp-text-muted)]">
          {guidance.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      ) : null}
      {guidance.suggestSignIn ? <Button variant="primary" onClick={() => useAppStore.getState().setAuthModalOpen(true, 'login')}>Sign in</Button> : null}
      <details className="border-t border-[var(--pp-border)] pt-3 text-xs text-[var(--pp-text-muted)]">
        <summary className="cursor-pointer font-medium">Technical details</summary>
        <p className="my-2 break-words font-mono">{error.category.toUpperCase()}: {error.code}</p>
        <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{error.message}</p>
      </details>
    </div>
  );
}

export function HttpResponseNotice({ status }: { status: number }) {
  const guidance = status === 401 ? 'Check this API’s authentication credentials in the request’s Auth tab.'
    : status === 403 ? 'Check that your API credentials have permission to access this resource.'
    : status === 404 ? 'Check the URL, route, and active environment.'
    : status === 429 ? 'The API is rate limiting requests. Check its Retry-After header before sending again.'
    : status >= 500 ? 'The API reported a server error. Review its response body and check the API service.'
    : 'Review the response body for validation details, then check the request parameters, headers, and body.';
  return (
    <div role="status" className="mb-3 space-y-1 border-b border-[var(--pp-border)] pb-3 text-sm">
      <p className="m-0 font-medium text-[var(--pp-text)]">The API returned HTTP {status}</p>
      <p className="m-0 text-[var(--pp-text-muted)]">{guidance} The response is available below.</p>
    </div>
  );
}
