import { freshOAuthAuth, clearOAuthSessions, hasManagedOAuthSession } from './oauth-session.js';
import { executeLocalAgent, unpairLocalAgent } from './local-agent.js';
import type { AuthConfig, Environment, RequestDefinition, RunResult } from '../contracts/index.js';
import { useAppStore } from '../store/useAppStore.js';
import { ApiClientError, executeBrowserDirect, postpeckerApi } from './client.js';

const activeControllers = new Map<string, AbortController>();

export interface RunRequestOptions {
  request: RequestDefinition;
  executionMode: 'backend-runner' | 'browser-direct' | 'local-agent';
  environmentId?: string;
  environmentVariables: Environment['variables'];
  collectionVariables?: Environment['variables'];
  globalVariables?: Environment['variables'];
  onComplete?: () => void;
}

/**
 * Executes a request while tracking per-request cancellation and loading state.
 * Duplicate calls for an already in-flight requestId are ignored.
 */
export async function executeRequestRun(options: RunRequestOptions): Promise<RunResult | null> {
  const {
    request,
    executionMode,
    environmentId,
    environmentVariables,
    collectionVariables = [],
    globalVariables,
    onComplete,
  } = options;
  if (activeControllers.has(request.id)) {
    return null;
  }

  const sessionAtStart = useAppStore.getState().sessionToken;
  const resolvedGlobals =
    globalVariables ?? useAppStore.getState().globalVariablesByWorkspace[request.workspaceId] ?? [];

  let requestWithCookies = request;
  let targetHost = '';
  try {
    targetHost = new URL(request.urlTemplate).hostname;
  } catch {
    targetHost = '';
  }
  if (request.settings.sendCookies && targetHost) {
    const stored = useAppStore
      .getState()
      .cookies.filter((c) => targetHost === c.domain || targetHost.endsWith(`.${c.domain}`));
    const hasCookieHeader = request.headers.some((h) => h.enabled && h.key.toLowerCase() === 'cookie');
    if (stored.length > 0 && !hasCookieHeader) {
      requestWithCookies = {
        ...request,
        headers: [
          ...request.headers,
          {
            id: `cookie-auto-${Date.now()}`,
            key: 'Cookie',
            value: stored.map((c) => `${c.name}=${c.value}`).join('; '),
            enabled: true,
          },
        ],
      };
    }
  }

  const runtimeSecretValues = new Set<string>();
  const redactRuntime = (value: string) => { for (const secret of runtimeSecretValues) if (secret) value = value.split(secret).join('***REDACTED***'); return value; };
  const controller = new AbortController();
  activeControllers.set(request.id, controller);
  useAppStore.getState().setSending(request.id, true);

  try {
    let collectionAuth: AuthConfig | undefined;
    let workspaceAuth: AuthConfig | undefined;
    // Browser and agent execution need inherited credentials resolved locally.
    // Ordinary backend sends still dispatch synchronously before their first await.
    if (executionMode === 'local-agent' || (requestWithCookies.auth.type === 'inherit' && (executionMode === 'browser-direct' || hasManagedOAuthSession()))) {
      const [tree, workspaces] = await Promise.all([
        postpeckerApi.listWorkspaceTree(request.workspaceId),
        postpeckerApi.listWorkspaces(),
      ]);
      if (controller.signal.aborted || useAppStore.getState().sessionToken !== sessionAtStart) return null;
      collectionAuth = tree.items.find(col => col.id === request.collectionId)?.auth;
      workspaceAuth = workspaces.items.find(ws => ws.id === request.workspaceId)?.defaultAuth;
      const inheritedAuth = collectionAuth && collectionAuth.type !== 'inherit' ? collectionAuth : workspaceAuth;
      if (requestWithCookies.auth.type === 'inherit' && inheritedAuth && (executionMode === 'browser-direct' || hasManagedOAuthSession(inheritedAuth))) {
        requestWithCookies = { ...requestWithCookies, auth: inheritedAuth };
      }
    }
    if (requestWithCookies.auth.type === 'oauth2') {
      requestWithCookies = { ...requestWithCookies, auth: await freshOAuthAuth(requestWithCookies.auth, controller.signal) };
      if (controller.signal.aborted || useAppStore.getState().sessionToken !== sessionAtStart) return null;
    }
    let runtimeEnvironment = environmentVariables, runtimeCollection = collectionVariables, runtimeGlobals = resolvedGlobals;
    if (executionMode !== 'backend-runner') {
      const combined = [...resolvedGlobals, ...collectionVariables, ...environmentVariables];
      const references = combined.filter(variable => variable.enabled && variable.isSecret && variable.secretRef?.startsWith('vault://')).map(variable => variable.secretRef!);
      if (references.length) {
        const publicValues = new Map(combined.filter(variable => variable.enabled && !variable.isSecret).map(variable => [variable.key, variable.localOverride || variable.value]));
        let target = requestWithCookies.urlTemplate;
        for (let depth = 0; depth < 20 && target.includes('{{'); depth++) { const next = target.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, key: string) => publicValues.get(key.trim()) ?? match); if (next === target) break; target = next; }
        const origin = new URL(target).origin;
        const resolved = await postpeckerApi.resolveManagedSecrets(request.workspaceId, [...new Set(references)], origin, controller.signal);
        if (controller.signal.aborted || useAppStore.getState().sessionToken !== sessionAtStart) return null;
        const values = new Map(resolved.values.map(secret => [secret.reference, secret.value]));
        if (references.some(reference => !values.has(reference))) throw new Error('A runtime secret could not be resolved. Check the workspace vault.');
        for (const value of values.values()) runtimeSecretValues.add(value);
        const apply = (variables: Environment['variables']) => variables.map(variable => variable.enabled && variable.isSecret && variable.secretRef?.startsWith('vault://') ? { ...variable, value: values.get(variable.secretRef) ?? '', secretRef: undefined, localOverride: undefined } : variable);
        runtimeEnvironment = apply(environmentVariables); runtimeCollection = apply(collectionVariables); runtimeGlobals = apply(resolvedGlobals);
        // Runtime values remain ephemeral and must not follow a redirect to an unapproved origin.
        requestWithCookies = { ...requestWithCookies, settings: { ...requestWithCookies.settings, followRedirects: false } };
      }
    }
    const result =
      executionMode === 'local-agent'
        ? await executeLocalAgent({ request: requestWithCookies, executionMode: 'local-agent', environmentId, environmentVariables: runtimeEnvironment, collectionVariables: runtimeCollection, globalVariables: runtimeGlobals, iterationData: {}, collectionAuth, workspaceAuth }, controller.signal)
        : executionMode === 'browser-direct'
        ? await executeBrowserDirect(
            requestWithCookies,
            [...runtimeGlobals, ...runtimeCollection, ...runtimeEnvironment],
            controller.signal,
          )
        : await postpeckerApi.executeViaBackend(
            {
              request: requestWithCookies,
              environmentId,
              environmentVariables,
              collectionVariables,
              globalVariables: resolvedGlobals,
              iterationData: {},
              executionMode: 'backend-runner',
            },
            controller.signal,
          );
    if (!result || useAppStore.getState().sessionToken !== sessionAtStart) return null;
    if (request.settings.storeCookies && targetHost && result.cookies?.length) {
      useAppStore.getState().mergeResponseCookies(targetHost, result.cookies);
    }
    useAppStore.getState().setResponse(request.id, result);
    useAppStore.getState().pushConsoleEntry({
      id: `con-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: result.finishedAt || new Date().toISOString(),
      requestId: request.id,
      method: result.redactedRequest?.method ?? request.method,
      url: result.redactedRequest?.url ?? request.urlTemplate,
      executionMode,
      status: result.status,
      statusCode: result.statusCode,
      totalMs: result.timings.totalMs,
      byteCount: result.byteCount,
      requestHeaders: result.redactedRequest?.headers?.map((h) => ({ key: h.key, value: h.value })) ??
        requestWithCookies.headers.filter((h) => h.enabled).map((h) => ({ key: h.key, value: h.value })),
      responseHeaders: (result.headers ?? []).map(header => ({ ...header, value: redactRuntime(header.value) })),
      consoleOutput: (result.consoleOutput ?? []).map(redactRuntime),
      errorMessage: result.error?.message ? redactRuntime(result.error.message) : null,
    });
    onComplete?.();
    return result;
  } catch (err) {
    if ( useAppStore.getState().sessionToken !== sessionAtStart) return null;
    const aborted = controller.signal.aborted;
    const fallback: RunResult = {
      runId: `err-${Date.now()}`,
      requestId: request.id,
      executionMode,
      status: aborted ? 'cancelled' : 'failed',
      statusCode: null,
      statusText: '',
      headers: [],
      cookies: [],
      bodyText: null,
      bodyBase64: null,
      contentType: null,
      byteCount: 0,
      truncated: false,
      timings: { totalMs: 0, dnsMs: null, connectMs: null, tlsMs: null, ttfbMs: null, downloadMs: null },
      assertions: [],
      consoleOutput: [],
      error: {
        category: aborted ? 'cancelled' : 'transport',
        code: aborted ? 'REQUEST_CANCELLED' : err instanceof ApiClientError ? err.status === 0 ? 'BACKEND_UNREACHABLE' : `BACKEND_HTTP_${err.status}` : executionMode === 'local-agent' ? 'LOCAL_AGENT_UNAVAILABLE' : 'EXECUTION_FAILED',
        message: aborted ? 'Request cancelled' : err instanceof Error ? redactRuntime(err.message) : 'Execution failed',
      },
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
    };
    useAppStore.getState().setResponse(request.id, fallback);
    return fallback;
  } finally {
    if (activeControllers.get(request.id) === controller) {
      activeControllers.delete(request.id);
      if (useAppStore.getState().sessionToken === sessionAtStart) useAppStore.getState().setSending(request.id, false);
    }
  }
}

/**
 * Cancels an in-flight request by ID. Safe to call repeatedly.
 */
export function cancelRequestRun(requestId: string): boolean {
  const controller = activeControllers.get(requestId);
  if (!controller) return false;
  controller.abort();
  return true;
}

/**
 * Cancels all in-flight requests (e.g., on workspace switch or unmount).
 */
export function cancelAllRequestRuns(): void {
  for (const controller of activeControllers.values()) {
    controller.abort();
  }
}

// Pending responses must not repopulate the next user's session.
useAppStore.subscribe((state, previous) => {
  if (state.sessionToken !== previous.sessionToken) { cancelAllRequestRuns(); unpairLocalAgent(); clearOAuthSessions(); }
});
