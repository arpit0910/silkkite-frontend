import type { HttpMonitorInput } from '../contracts/http-monitor.js';
import { SidebarPreferencesSchema, type SidebarPreferencesPatch } from '../contracts/sidebar-preferences.js';
import type {
  ApiError,
  AuditLogEntry,
  Collection,
  Environment,
  ExecuteRequestPayload,
  Folder,
  OrgMember,
  RequestDefinition,
  Role,
  RunResult,
  Workspace,
} from '../contracts/index.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export function safeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly apiError?: ApiError;

  constructor(status: number, message: string, apiError?: ApiError) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.apiError = apiError;
  }
}

export interface AccessControlReport {
  requestId: string;
  testedAt: string;
  results: Array<{
    identity: string;
    expected: 'allow' | 'deny';
    statusCode: number | null;
    outcome: 'passed' | 'failed' | 'inconclusive';
    message: string;
  }>;
}

let sessionToken: string | null = (() => { try { return typeof window !== 'undefined' ? window.localStorage.getItem('pp_session_token') : null; } catch { return null; } })();

export function setSessionToken(token: string | null): void {
  sessionToken = token;
  try { if (typeof window !== 'undefined') {
    if (token) window.localStorage.setItem('pp_session_token', token);
    else window.localStorage.removeItem('pp_session_token');
  } } catch { /* Restricted storage: this sign-in remains in memory until the page closes. */ }
}

export function getSessionToken(): string | null {
  return sessionToken;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const requestToken = sessionToken;
  const longRunning = /\/(?:runs|protocols)\/|\/(?:run|load-test|security\/access-control|security\/negative-tests)$/.test(path);
  const deadline = AbortSignal.timeout(longRunning ? 660000 : 30000);
  const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  const targetMethod = init.method?.toUpperCase();
  const method = targetMethod && ['DELETE', 'PATCH', 'PUT'].includes(targetMethod) ? 'POST' : init.method;
  if (method === 'POST' && targetMethod && targetMethod !== 'POST') {
    headers.set('X-HTTP-Method-Override', targetMethod);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, method, headers, signal });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    if (deadline.aborted) throw new ApiClientError(408, 'SilkKite took too long to respond. Check the connection and refresh before retrying a save, import or run; the server may have completed it.');
    throw new ApiClientError(0, 'Cannot connect to SilkKite. Check that the backend is running and the API address or development proxy is configured correctly.');
  }

  if (sessionToken !== requestToken) throw new ApiClientError(401, 'Session changed while the request was in progress');

  if (!res.ok) {
    let parsed: ApiError | undefined;
    try {
      parsed = (await res.json()) as ApiError;
    } catch {
      parsed = undefined;
    }
    if (sessionToken !== requestToken) throw new ApiClientError(401, 'Session changed while the request was in progress');
    if (res.status === 404 && headers.has('X-HTTP-Method-Override') && /^Cannot POST\b/.test(parsed?.message ?? '')) {
      throw new ApiClientError(404, 'This action requires the updated SilkKite backend. Deploy and restart the backend before updating the frontend, then refresh.', parsed);
    }
    if (res.status === 401 && (parsed?.code === 'SESSION_REVOKED' || parsed?.code === 'INVALID_TOKEN')) {
      setSessionToken(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pp:session-revoked', {
            detail: parsed?.message ?? 'Signed in on another device. This session has been signed out.',
          }),
        );
      }
    }
    const fields = parsed?.fieldErrors?.slice(0, 3).map(item => `${item.field}: ${item.message}`).join('; ');
    throw new ApiClientError(res.status, fields ? `${parsed?.message ?? 'Check your input'}. ${fields}` : parsed?.message ?? (res.status === 429 ? 'Too many requests. Wait a moment, then try again.' : `HTTP ${res.status}`), parsed);
  }
  if (res.status === 204) return undefined as T;
  let data: T;
  try {
    data = await res.json() as T;
  } catch {
    if (init.signal?.aborted) throw new DOMException('Request cancelled', 'AbortError');
    if (deadline.aborted) throw new ApiClientError(408, 'The API response timed out. Refresh to check whether your action completed before retrying.');
    throw new ApiClientError(502, 'SilkKite received an invalid API response. Check that the API address or proxy points to the backend service.');
  }
  if (sessionToken !== requestToken) throw new ApiClientError(401, 'Session changed while the request was in progress');
  return data;
}

export interface PlatformOverview {
  users: number; verifiedUsers: number; newUsers7d: number; teams: number; workspaces: number;
  collections: number; requests: number; runs24h: number; failedRuns24h: number; crashes24h: number;
}
export interface PlatformUser { id: string; email: string; displayName: string; createdAt: string; verifiedAt: string | null; teamCount: number }
export interface ApplicationCrash { releaseId?: string; requestId?: string | null; id: string; source: 'browser' | 'backend'; errorName: string; location: string; frames: string[]; createdAt: string }

async function downloadEmailFile(path: string, fallbackName: string): Promise<void> {
  const requestToken = sessionToken;
  const response = await fetch(`${API_BASE}${path}`, { headers: requestToken ? { Authorization: `Bearer ${requestToken}` } : {} });
  if (!response.ok) throw new ApiClientError(response.status, 'Could not download email file');
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const encodedName = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const plainName = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
  const filename = encodedName ? decodeURIComponent(encodedName) : plainName ?? fallbackName;
  const blob = await response.blob();
  if (requestToken !== sessionToken) throw new Error('Session changed');
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

export const postpeckerApi = {
  async emailSource(inboxId: string, messageId: string, signal?: AbortSignal): Promise<string> {
    const requestToken = sessionToken;
    const response = await fetch(`${API_BASE}/email-sandbox/inboxes/${encodeURIComponent(inboxId)}/messages/${encodeURIComponent(messageId)}/source`, { signal, headers: requestToken ? { Authorization: `Bearer ${requestToken}` } : {} });
    if (!response.ok) throw new ApiClientError(response.status, 'Could not load original source');
    const text = await response.text();
    if (requestToken !== sessionToken) throw new Error('Session changed');
    return text;
  },
  emailInboxes: (workspaceId:string) => apiFetch<Array<{ id: string; name: string; address: string; createdAt: string; messageCount: number; storageBytes: number; storageLimitBytes: number }>>(`/email-sandbox/inboxes?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: 'no-store' }),
  createEmailInbox: (name: string,workspaceId:string) => apiFetch<{ id: string; name: string; address: string; smtp: { host: string; port: number; username: string; requireStartTls: boolean }; password: string; storageLimitBytes: number; retentionDays: number }>('/email-sandbox/inboxes', { method: 'POST', body: JSON.stringify({ name,workspaceId }) }),
  emailInboxSettings: (id: string) => apiFetch<{ id: string; name: string; address: string; smtp: { host: string; port: number; username: string; requireStartTls: boolean }; password: string | null; storageBytes: number; storageLimitBytes: number; retentionDays: number }>(`/email-sandbox/inboxes/${encodeURIComponent(id)}/settings`, { cache: 'no-store' }),
  renameEmailInbox: (id: string, name: string) => apiFetch<{ ok: boolean }>(`/email-sandbox/inboxes/${encodeURIComponent(id)}`, { method:'PATCH', body:JSON.stringify({name}) }),
  rotateEmailCredentials: (id: string) => apiFetch<{ smtp: { host:string;port:number;username:string;requireStartTls:boolean };password:string }>(`/email-sandbox/inboxes/${encodeURIComponent(id)}/credentials/rotate`, { method:'POST' }),
  deleteEmailInbox: (id: string) => apiFetch<{ ok:boolean }>(`/email-sandbox/inboxes/${encodeURIComponent(id)}`, { method:'DELETE' }),
  emailInboxMessages: (id: string, q: string, offset: number, limit=25) => apiFetch<{ items: Array<{ id: string; from: Array<{ name: string; address: string }>; to: Array<{ name: string; address: string }>; cc: Array<{ name: string; address: string }>; envelopeRecipients: string[]; subject: string; receivedAt: string }>; total:number;limit:number;offset:number }>(`/email-sandbox/inboxes/${encodeURIComponent(id)}/messages?q=${encodeURIComponent(q)}&offset=${offset}&limit=${limit}`, { cache: 'no-store' }),
  emailMessage: (inboxId: string, messageId: string) => apiFetch<{ id: string; from: Array<{ name: string; address: string }>; to: Array<{ name: string; address: string }>; cc: Array<{ name: string; address: string }>; envelopeRecipients: string[]; subject: string; headers: Array<{ key: string; line: string }>; text: string; html: string; receivedAt: string; attachments: Array<{ id: string; filename: string; contentType: string; sizeBytes: number; contentId: string; isInline: boolean }> }>(`/email-sandbox/inboxes/${encodeURIComponent(inboxId)}/messages/${encodeURIComponent(messageId)}`, { cache: 'no-store' }),
  deleteEmailMessage: (inboxId: string,messageId: string) => apiFetch<{ok:boolean}>(`/email-sandbox/inboxes/${encodeURIComponent(inboxId)}/messages/${encodeURIComponent(messageId)}`,{method:'DELETE'}),
  clearEmailMessages: (inboxId: string) => apiFetch<{deleted:number}>(`/email-sandbox/inboxes/${encodeURIComponent(inboxId)}/messages`,{method:'DELETE'}),
  async downloadEmailSource(inboxId:string,messageId:string):Promise<void>{await downloadEmailFile(`/email-sandbox/inboxes/${encodeURIComponent(inboxId)}/messages/${encodeURIComponent(messageId)}/source`,`${messageId}.eml`);},
  async downloadEmailAttachment(inboxId: string, messageId: string, attachmentId: string): Promise<void> {
    await downloadEmailFile(`/email-sandbox/inboxes/${encodeURIComponent(inboxId)}/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,'attachment');
  },
  platformAdminLogin: (email: string, password: string, otp?: string) => apiFetch<{ accessToken: string }>('/platform-admin/login', { method: 'POST', body: JSON.stringify({ email, password, otp }) }),
  platformAdminMe: () => apiFetch<{ email: string; displayName: string; mfaEnabled: boolean; mfaVerified: boolean }>('/platform-admin/me', { cache: 'no-store' }),
  platformMfaSetup: () => apiFetch<{ secret: string; uri: string }>('/platform-admin/mfa/setup', { method: 'POST' }),
  platformMfaConfirm: (code: string) => apiFetch<{ accessToken: string; recoveryCodes: string[] }>('/platform-admin/mfa/confirm', { method: 'POST', body: JSON.stringify({ code }) }),
  platformHealth: () => apiFetch<{ diskFreeBytes: number; email: { attempts24h: number; failures24h: number; lastSuccess: string | null; lastFailure: string | null }; monitors: { total: number; running: number; failed: number }; database: string; process: { startedAt: string; requests: number; serverErrors: number; avgMs: number; maxMs: number; uptimeSeconds: number; memoryBytes: number; releaseId: string; recentRequests: Array<{ requestId: string; route: string; status: number; milliseconds: number; at: string }> }; backups: { lastSuccess: string | null; lastFailure: string | null; files: Array<{ name: string; bytes: number }> } }>('/platform-admin/health', { cache: 'no-store' }),
  platformBackup: () => apiFetch<{ name: string }>('/platform-admin/backups', { method: 'POST' }),
  platformAudit: (offset: number) => apiFetch<{ items: Array<{ id: string; actorId: string; action: string; resourceId: string; createdAt: string }>; total: number }>(`/platform-admin/audit?offset=${offset}`, { cache: 'no-store' }),
  platformIncidents: (offset: number) => apiFetch<{ items: Array<{ fingerprint: string; source: string; errorName: string; location: string; releaseId: string; occurrences: number; firstSeen: string; lastSeen: string; status: string }>; total: number }>(`/platform-admin/incidents?offset=${offset}`, { cache: 'no-store' }),
  platformResolveIncident: (id: string) => apiFetch<{ resolved: boolean }>(`/platform-admin/incidents/${encodeURIComponent(id)}/resolve`, { method: 'POST' }),
  platformOverview: () => apiFetch<PlatformOverview>('/platform-admin/overview', { cache: 'no-store' }),
  platformUsers: (search: string, offset: number) => apiFetch<{ items: PlatformUser[]; total: number }>(`/platform-admin/users?${new URLSearchParams({ search, offset: String(offset) })}`, { cache: 'no-store' }),
  platformCrashes: (offset: number) => apiFetch<{ items: ApplicationCrash[]; total: number }>(`/platform-admin/crashes?offset=${offset}`, { cache: 'no-store' }),
  health: () => apiFetch<{ status: string }>('/health/live'),
  me: () =>
    apiFetch<{
      user: { userId: string; email: string; displayName: string; organisationId: string; role: string };
      organisation: { id: string; name: string } | null;
    }>('/me'),
  getSidebarPreferences: async (signal?: AbortSignal) => SidebarPreferencesSchema.parse(
    await apiFetch('/me/preferences', { signal, cache: 'no-store' }),
  ),
  patchSidebarPreferences: async (patch: SidebarPreferencesPatch, signal?: AbortSignal) => SidebarPreferencesSchema.parse(
    await apiFetch('/me/preferences', { method: 'POST', body: JSON.stringify(patch), signal }),
  ),
  logout: () => apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  listPersonalAccessTokens: () =>
    apiFetch<{
      items: Array<{
        id: string;
        name: string;
        tokenPrefix: string;
        scopes: string[];
        expiresAt: string | null;
        lastUsedAt: string | null;
        createdAt: string;
        revokedAt: string | null;
      }>;
    }>('/auth/tokens'),
  createPersonalAccessToken: (payload: { name: string; scopes?: string[]; expiresInDays?: number | null }) =>
    apiFetch<{
      id: string;
      name: string;
      tokenPrefix: string;
      token: string;
      scopes: string[];
      expiresAt: string | null;
      createdAt: string;
    }>('/auth/tokens', { method: 'POST', body: JSON.stringify(payload) }),
  revokePersonalAccessToken: (id: string) =>
    apiFetch<{ revoked: boolean }>(`/auth/tokens/${id}`, { method: 'DELETE' }),
  devLogin: (payload: {
    email: string;
    displayName?: string;
    organisationId?: string;
    organisationName?: string;
    role?: string;
  }) =>
    apiFetch<{ accessToken: string; user: Record<string, string> }>('/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: { email: string; password: string; displayName?: string; teamName?: string }) =>
    apiFetch<{ accessToken: string; verificationEmailSent: boolean; user: { userId: string; email: string; displayName: string; organisationId: string; role: string } }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string; organisationId?: string }) =>
    apiFetch<{ accessToken: string; user: { userId: string; email: string; displayName: string; organisationId: string; role: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email: string) =>
    apiFetch<{ ok: boolean; message: string; resetToken?: string; expiresAt?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  verifyEmail: (token: string) =>
    apiFetch<{ ok: boolean; message: string }>('/auth/verify-email', {
      method: 'POST', body: JSON.stringify({ token }),
    }),
  resendVerification: (email: string) =>
    apiFetch<{ ok: boolean; message: string }>('/auth/resend-verification', {
      method: 'POST', body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { token: string; newPassword: string }) =>
    apiFetch<{ ok: boolean; message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  switchOrganisation: (organisationId: string) =>
    apiFetch<{ accessToken: string; user: { userId: string; email: string; displayName: string; organisationId: string; role: string } }>('/auth/switch-org', {
      method: 'POST',
      body: JSON.stringify({ organisationId }),
    }),
  listOrganisations: () =>
    apiFetch<{ items: Array<{ id: string; name: string; slug: string; createdAt: string }> }>('/organisations'),
  createOrganisation: (name: string) =>
    apiFetch<{ id: string; name: string; workspace: Workspace; accessToken: string }>('/organisations', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  listInvitations: (orgId: string) =>
    apiFetch<{ items: Array<{ id: string; email: string; role: string; token: string; invitedBy: string; status: string; createdAt: string }> }>(
      `/organisations/${encodeURIComponent(orgId)}/invitations`,
    ),
  createInvitation: (orgId: string, payload: { email: string; role: Role }) =>
    apiFetch<{ id: string; email: string; role: string; token: string; status: string; emailSent: boolean; memberUpdated: boolean }>(
      `/organisations/${encodeURIComponent(orgId)}/invitations`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  revokeInvitation: (orgId: string, inviteId: string) =>
    apiFetch<{ deleted: boolean }>(
      `/organisations/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(inviteId)}/revoke`,
      { method: 'POST' },
    ),
  acceptInvitation: (token: string) =>
    apiFetch<{ organisation: { id: string; name: string }; role: string; accessToken: string }>(
      '/invitations/accept',
      { method: 'POST', body: JSON.stringify({ token }) },
    ),
  oauth2ClientCredentials: (payload: {
    tokenUrl: string;
    clientId: string;
    clientSecret: string;
    scope?: string;
  }) =>
    apiFetch<{ accessToken: string; refreshToken?: string; tokenType: string; expiresAt?: string }>(
      '/oauth2/client-credentials',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  oauth2Refresh: (payload: { tokenUrl: string; clientId: string; clientSecret?: string; refreshToken: string; scope?: string }) =>
    apiFetch<{ accessToken: string; refreshToken?: string; expiresAt?: string }>('/oauth2/refresh', { method: 'POST', body: JSON.stringify(payload) }),
  oauth2PkceStart: (payload: {
    authorizationUrl: string;
    clientId: string;
    redirectUri: string;
    scope?: string;
  }) =>
    apiFetch<{ authorizationUrl: string; state: string }>('/oauth2/pkce/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  oauth2PkceExchange: (payload: {
    tokenUrl: string;
    clientId: string;
    code: string;
    redirectUri: string;
    state: string;
  }) =>
    apiFetch<{ accessToken: string; refreshToken?: string; tokenType: string; expiresAt?: string }>(
      '/oauth2/pkce/exchange',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  listWorkspaces: () => apiFetch<{ items: Workspace[] }>('/workspaces'),
  createWorkspace: (payload: { name: string; visibility: 'private' | 'team' | 'organisation' }) =>
    apiFetch<Workspace>('/workspaces', { method: 'POST', body: JSON.stringify(payload) }),
  updateWorkspace: (id: string, payload: Partial<Workspace>) =>
    apiFetch<Workspace>(`/workspaces/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  exportWorkspaceBackup: (id: string) =>
    apiFetch<Record<string, unknown>>(`/workspaces/${encodeURIComponent(id)}/backup`),

  listWorkspaceTree: (workspaceId: string) =>
    apiFetch<{
      items: Collection[];
      folders: Folder[];
      requests: RequestDefinition[];
      examples?: Array<{
        id: string;
        workspaceId: string;
        requestId: string;
        name: string;
        statusCode: number;
        statusText?: string;
        headers?: Array<{ id?: string; key?: string; name?: string; value: string; enabled?: boolean }>;
        body?: string | null;
        bodyText?: string | null;
      }>;
    }>(
      `/collections?workspaceId=${encodeURIComponent(workspaceId)}`,
    ),
  createCollection: (payload: Partial<Collection> & { workspaceId: string; name: string }) =>
    apiFetch<Collection>('/collections', { method: 'POST', body: JSON.stringify(payload) }),
  updateCollection: (id: string, payload: Partial<Collection> & { expectedVersion?: number }) =>
    apiFetch<Collection>(`/collections/${encodeURIComponent(id)}/update`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCollectionCode: (id: string) =>
    apiFetch<{ collectionId: string; code: string }>(`/collections/${encodeURIComponent(id)}/code`),
  listCollectionJoinedMembers: (id: string) =>
    apiFetch<{ items: Array<{ userId: string; email: string; displayName: string; joinedAt: string }> }>(
      `/collections/${encodeURIComponent(id)}/joined-members`,
    ),
  removeCollectionJoinedMember: (id: string, userId: string) =>
    apiFetch<{ removed: boolean; userId: string }>(
      `/collections/${encodeURIComponent(id)}/joined-members/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    ),
  joinCollectionByCode: (code: string) =>
    apiFetch<{ joined: boolean; collection: Collection; code: string }>('/collections/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  forkCollection: (collectionId: string, workspaceId: string) =>
    apiFetch<Collection>(`/collections/${encodeURIComponent(collectionId)}/fork`, {
      method: 'POST',
      body: JSON.stringify({ workspaceId }),
    }),
  mergeCollections: (payload: {
    workspaceId: string;
    collectionIds: string[];
    name: string;
    deleteSources?: boolean;
  }) =>
    apiFetch<{ collection: Collection; mergedCount: number; requestCount: number }>('/collections/merge', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCollection: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/collections/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  leaveCollection: (id: string) =>
    apiFetch<{ removed: boolean; id: string }>(`/collections/${encodeURIComponent(id)}/leave`, { method: 'DELETE' }),

  createFolder: (payload: Partial<Folder> & { workspaceId: string; collectionId: string; name: string }) =>
    apiFetch<Folder>('/folders', { method: 'POST', body: JSON.stringify(payload) }),
  updateFolder: (id: string, payload: Partial<Folder>) =>
    apiFetch<Folder>(`/folders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteFolder: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/folders/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createRequest: (payload: Partial<RequestDefinition> & { workspaceId: string; collectionId: string | null; name: string }) =>
    apiFetch<RequestDefinition>('/requests', { method: 'POST', body: JSON.stringify(payload) }),
  updateRequest: (id: string, payload: Partial<RequestDefinition> & { expectedVersion?: number }) =>
    apiFetch<RequestDefinition>(`/requests/${encodeURIComponent(id)}/update`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRequest: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/requests/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listEnvironments: (workspaceId: string) =>
    apiFetch<{ items: Environment[] }>(`/environments?workspaceId=${encodeURIComponent(workspaceId)}`),
  saveEnvironment: (payload: Partial<Environment> & { workspaceId: string; name: string }) =>
    apiFetch<Environment>('/environments', { method: 'POST', body: JSON.stringify({ ...payload, expectedVersion: payload.version }) }),
  deleteEnvironment: (id: string, workspaceId?: string) =>
    apiFetch<{ deleted: boolean }>(
      `/environments/${encodeURIComponent(id)}${workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ''}`,
      { method: 'DELETE' },
    ),

  listExamples: (requestId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        requestId: string;
        name: string;
        statusCode: number;
        statusText?: string;
        headers?: Array<{ name: string; value: string }>;
        body?: string | null;
        bodyText?: string | null;
      }>;
    }>(`/requests/${encodeURIComponent(requestId)}/examples`),
  saveExample: (payload: {
    workspaceId: string;
    requestId: string;
    name: string;
    statusCode: number;
    headers?: Array<{ name: string; value: string }>;
    body?: string | null;
    bodyText?: string | null;
  }) =>
    apiFetch<{ id: string; name: string }>('/examples', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: payload.workspaceId,
        requestId: payload.requestId,
        name: payload.name,
        statusCode: payload.statusCode,
        headers: (payload.headers ?? []).map((h, idx) => ({
          id: `hdr-${idx}-${h.name}`,
          key: h.name,
          value: h.value,
          enabled: true,
        })),
        body: payload.body ?? payload.bodyText ?? '',
      }),
    }),
  updateExample: (
    id: string,
    patch: {
      name?: string;
      statusCode?: number;
      statusText?: string;
      headers?: Array<{ name: string; value: string }>;
      body?: string | null;
    },
  ) =>
    apiFetch<{ id: string; name: string }>(`/examples/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteExample: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/examples/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  refreshCollection: (
    id: string,
    payload: { content: string; apply?: boolean; removeMissing?: boolean },
  ) =>
    apiFetch<{
      applied: boolean;
      added: Array<{ name: string; method: string; urlTemplate: string }>;
      updated: Array<{ id: string; name: string; method: string; urlTemplate: string; changes: string[]; hasPostResponseScript: boolean; exampleCount: number }>;
      removed: Array<{ id: string; name: string; method: string; urlTemplate: string }>;
      unchangedCount: number;
      warnings: Array<{ path: string; severity: string; message: string }>;
    }>(`/collections/${encodeURIComponent(id)}/refresh`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  executeViaBackend: (payload: ExecuteRequestPayload, signal?: AbortSignal) =>
    apiFetch<RunResult>('/runs/execute', { method: 'POST', body: JSON.stringify(payload), signal }),
  testNegativeValidation: (collectionId: string, payload: { requestId: string; specId: string; environmentId?: string; authorized: true }, signal?: AbortSignal) => apiFetch<{ baselinePassed: boolean; baselineStatusCode: number | null; generatedCases: number; message: string; results: Array<{ name: string; statusCode: number | null; outcome: 'passed' | 'failed' | 'inconclusive'; message: string }> }>(`/collections/${encodeURIComponent(collectionId)}/security/negative-tests`, { method: 'POST', body: JSON.stringify(payload), signal }),
  testAccessControl: (
    collectionId: string,
    payload: {
      requestId: string;
      environmentId?: string;
      authorized: true;
      identities: Array<{ name: string; token: string; tokenVariable?: string; expected: 'allow' | 'deny'; pathVariables?: Record<string, string>; expectedJson?: { path: string; equals: string | number | boolean | null } }>;
    },
    signal?: AbortSignal,
  ) => apiFetch<AccessControlReport>(`/collections/${encodeURIComponent(collectionId)}/security/access-control`, {
    method: 'POST', body: JSON.stringify(payload), signal,
  }),
  runCollection: (
    collectionId: string,
    payload: {
      requestIds?: string[];
      setupRequestId?: string;
      cleanupRequestId?: string;
      environmentVariables?: Environment['variables'];
      iterationDataFormat?: 'json' | 'csv';
      iterationDataContent?: string;
      stopOnError?: boolean;
    },
    signal?: AbortSignal,
  ) =>
    apiFetch<{
      runId: string;
      status: 'completed' | 'failed' | 'cancelled';
      totalIterations: number;
      totalRequests: number;
      passedRequests: number;
      failedRequests: number;
      totalAssertions: number;
      passedAssertions: number;
      failedAssertions: number;
      items: Array<{
        iteration: number;
        requestId: string;
        requestName: string;
        method: string;
        result: RunResult;
      }>;
    }>(`/collections/${encodeURIComponent(collectionId)}/run`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    }),
  cancelRun: (runId: string) =>
    apiFetch<{ cancelled: boolean }>(`/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST' }),
  runCollectionLoadTest: (
    collectionId: string,
    payload: {
      virtualUsers: number;
      iterationsPerVu: number;
      profile?: 'steady' | 'burst-spam' | 'spike' | 'ramp-up';
      thinkTimeMs?: number;
      maxRequests?: number;
      environmentVariables: Environment['variables'];
      maxP95Ms?: number;
      minPassRate?: number;
      distributed?: boolean;
      runnerIds?: string[];
    },
    signal?: AbortSignal,
  ) =>
    apiFetch<{
      runId: string;
      distributed?: boolean;
      profile?: 'steady' | 'burst-spam' | 'spike' | 'ramp-up';
      virtualUsers: number;
      totalRequests: number;
      passedRequests: number;
      failedRequests: number;
      rateLimitedCount?: number;
      statusBreakdown?: Record<string, number>;
      durationMs?: number;
      rps?: number;
      avgMs?: number;
      p95Ms?: number;
      passRate?: number;
      latencyMs?: { min: number; avg: number; p50: number; p95: number; p99: number; max: number };
      slaPassed: boolean;
      slaFailures?: string[];
      nodeMetrics?: Array<{
        runnerId: string;
        runnerName: string;
        region: string;
        virtualUsers: number;
        totalRequests: number;
        passedRequests: number;
        failedRequests: number;
        avgMs: number;
        p95Ms: number;
      }>;
    }>(`/collections/${encodeURIComponent(collectionId)}/load-test`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    }),
  scanCollectionSecrets: (collectionId: string) =>
    apiFetch<{ findings: Array<{ location: string; kind: string; snippet: string }> }>(
      `/collections/${encodeURIComponent(collectionId)}/scan-secrets`,
      { method: 'POST' },
    ),
  listHistory: (workspaceId: string) =>
    apiFetch<{ items: RunResult[] }>(`/runs/history?workspaceId=${encodeURIComponent(workspaceId)}`),

  previewImport: (payload: {
    workspaceId: string;
    format: 'postman-v2.1' | 'postman-environment' | 'postpecker-native' | 'curl' | 'openapi-3' | 'asyncapi' | 'har' | 'insomnia' | 'bruno';
    content: string;
  }) =>
    apiFetch<{
      format: string;
      collection?: Collection;
      folders: Folder[];
      requests: RequestDefinition[];
      environment?: Environment;
      warnings: Array<{ path: string; severity: string; message: string }>;
      unsupportedFeatures: string[];
      quarantinedScriptCount: number;
    }>('/imports/preview', { method: 'POST', body: JSON.stringify(payload) }),
  previewImportFromUrl: (payload: {
    workspaceId: string;
    url: string;
    format?: 'postman-v2.1' | 'postman-environment' | 'postpecker-native' | 'curl' | 'openapi-3' | 'asyncapi' | 'har' | 'insomnia' | 'bruno';
  }) =>
    apiFetch<{
      format: string;
      collection?: Collection;
      folders: Folder[];
      requests: RequestDefinition[];
      environment?: Environment;
      warnings: Array<{ path: string; severity: string; message: string }>;
      unsupportedFeatures: string[];
      quarantinedScriptCount: number;
      fetchedContent: string;
      sourceUrl: string;
    }>('/imports/preview-url', { method: 'POST', body: JSON.stringify(payload) }),
  commitImport: (payload: {
    workspaceId: string;
    format: 'postman-v2.1' | 'postman-environment' | 'postpecker-native' | 'curl' | 'openapi-3' | 'asyncapi' | 'har' | 'insomnia' | 'bruno';
    content: string;
    setupVariables?: Array<{ key: string; value: string; isSecret: boolean }>;
  }) => apiFetch<{ committed: boolean; collectionId?: string; environmentId?: string }>('/imports/commit', { method: 'POST', body: JSON.stringify(payload) }),

  exportCollection: (collectionId: string, format: 'postpecker-native' | 'postman-v2.1' | 'openapi-3') =>
    apiFetch<{ document: unknown; warnings: Array<{ message: string }> }>('/exports', {
      method: 'POST',
      body: JSON.stringify({ collectionId, format }),
    }),

  listOrgMembers: (orgId: string) =>
    apiFetch<{ items: OrgMember[] }>(`/organisations/${encodeURIComponent(orgId)}/members`),
  addOrgMember: (
    orgId: string,
    payload: { email: string; displayName: string; role: Role },
  ) =>
    apiFetch<OrgMember>(`/organisations/${encodeURIComponent(orgId)}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOrgMemberRole: (orgId: string, memberId: string, role: Role) =>
    apiFetch<OrgMember>(
      `/organisations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(memberId)}/update`,
      { method: 'POST', body: JSON.stringify({ role }) },
    ),
  removeOrgMember: (orgId: string, memberId: string) =>
    apiFetch<{ deleted: boolean }>(
      `/organisations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(memberId)}/remove`,
      { method: 'POST' },
    ),
  listCatalog: () =>
    apiFetch<{
      imports: Array<{ collectionId: string; collectionName: string; sourceId: string; importedVersion: string; currentVersion: string; updateAvailable: boolean }>;
      items: Array<{
        collectionId: string;
        organisationId: string;
        name: string;
        description: string;
        requestCount: number;
        publishedBy: string;
        publishedAt: string;
        owner: string; lifecycle: 'draft' | 'active' | 'deprecated'; version: string; tags: string[];
      }>;
    }>('/catalog'),
  previewCatalog: (id: string) => apiFetch<{ collectionId: string; name: string; description: string; requests: Array<{ name: string; method: string; protocol: string; bodyMode: string; authType: string }>; variables: Array<{ key: string; isSecret: boolean }> }>(`/catalog/${encodeURIComponent(id)}`),
  importCatalog: (id: string, workspaceId: string) => apiFetch<Collection>(`/catalog/${encodeURIComponent(id)}/import`, { method: 'POST', body: JSON.stringify({ workspaceId }) }),
  unpublishCatalog: (id: string) => apiFetch<{ deleted: boolean }>(`/catalog/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  publishToCatalog: (collectionId: string, metadata?: { owner: string; lifecycle: string; version: string; tags: string[] }) =>
    apiFetch<{ collectionId: string; name: string }>(`/collections/${encodeURIComponent(collectionId)}/publish-catalog`, {
      method: 'POST', body: metadata ? JSON.stringify(metadata) : undefined,
    }),
  lintCollectionGovernance: (collectionId: string) =>
    apiFetch<{
      score: number;
      findings: Array<{ severity: 'error' | 'warning' | 'info'; rule: string; location: string; message: string }>;
    }>(`/collections/${encodeURIComponent(collectionId)}/governance-lint`, { method: 'POST' }),
  listCollectionPrs: (collectionId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        sourceCollectionId: string;
        targetCollectionId: string;
        title: string;
        status: 'open' | 'merged';
        createdBy: string;
        createdAt: string;
        approvals: Array<{ userId: string; email: string; approvedAt: string }>;
        comments: Array<{ id: string; email: string; text: string; createdAt: string }>;
        ci: { status: string; url?: string; recordedBy?: string };
        diff: {
          added: Array<{ name: string; method: string; urlTemplate: string }>;
          modified: Array<{ name: string; method: string; urlTemplate: string; changes?: string[] }>;
          removed: Array<{ name: string; method: string; urlTemplate: string }>;
        };
      }>;
    }>(`/collections/${encodeURIComponent(collectionId)}/pull-requests`),
  createCollectionPr: (collectionId: string, payload: { targetCollectionId: string; title: string }) =>
    apiFetch<{ id: string; title: string }>(`/collections/${encodeURIComponent(collectionId)}/pull-requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approveCollectionPr: (id: string) => apiFetch(`/pull-requests/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
  commentCollectionPr: (id: string, text: string) => apiFetch(`/pull-requests/${encodeURIComponent(id)}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
  recordCollectionPrCi: (id: string, payload: { status: 'pending' | 'passed' | 'failed'; url?: string }) => apiFetch(`/pull-requests/${encodeURIComponent(id)}/ci`, { method: 'POST', body: JSON.stringify(payload) }),
  mergeCollectionPr: (prId: string) =>
    apiFetch<{ id: string; status: string }>(`/pull-requests/${encodeURIComponent(prId)}/merge`, { method: 'POST' }),
  syncExternalVault: (
    workspaceId: string,
    payload: {
      provider: 'hashicorp-kv2' | 'aws-secrets-manager' | 'azure-key-vault' | 'gcp-secret-manager' | 'custom-json';
      url?: string;
      token?: string;
      region?: string;
      secretName?: string;
      accessKeyId?: string;
      secretAccessKey?: string;
      sessionToken?: string;
      vaultName?: string;
      projectId?: string;
      targetEnvironmentId?: string; storeAsReferences?: boolean; targetOrigins?: string[];
    },
  ) =>
    apiFetch<{ provider: string; environmentId: string; syncedKeys: string[] }>(
      `/workspaces/${encodeURIComponent(workspaceId)}/vault/sync`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  listMockLogs: (workspaceId: string) =>
    apiFetch<{
      items: Array<{ id: string; method: string; path: string; statusCode: number; stateful: boolean; timestamp: string }>;
    }>(`/mock-logs/${encodeURIComponent(workspaceId)}`),
  registerWebhook: (workspaceId: string) => apiFetch<{ token: string; expiresAt: string }>('/hooks/register', { method: 'POST', body: JSON.stringify({ workspaceId }) }),
  webhookCaptureUrl: (token: string) => {
    const path = `${API_BASE.replace(/\/$/, '')}/hooks/${encodeURIComponent(token)}`;
    return typeof window === 'undefined' ? path : new URL(path, window.location.origin).href;
  },
  listWebhookEvents: (token: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        method: string;
        headers: Record<string, string>;
        query: Record<string, unknown>;
        body: string;
        receivedAt: string;
      }>;
    }>(`/hooks/${encodeURIComponent(token)}/events`),
  clearWebhookEvents: (token: string) =>
    apiFetch<{ cleared: boolean }>(`/hooks/${encodeURIComponent(token)}/events`, { method: 'DELETE' }),
  listAuditLogs: () => apiFetch<{ items: AuditLogEntry[] }>('/audit'),
  pushSync: (workspaceId: string, operations: unknown[]) =>
    apiFetch<{
      applied: string[];
      conflicts: Array<{ entityId: string; serverVersion: number; serverState?: unknown }>;
    }>('/sync/push', { method: 'POST', body: JSON.stringify({ workspaceId, operations }) }),
  pullSync: (workspaceId: string, since = 0) =>
    apiFetch<{ sequence: number; events: unknown[] }>(
      `/sync/pull?workspaceId=${encodeURIComponent(workspaceId)}&since=${since}`,
    ),

  monitorHistory: (id: string, workspaceId: string) => apiFetch<{ notifications: { emailEnabled: boolean; webhookConfigured: boolean }; policy: { runnerId: string | null; runnerTokenRef: string | null; failureThreshold: number; cooldownMinutes: number; notifyRecovery: boolean; maintenanceUntil: string | null }; failures: number; incidentOpen: boolean; lastNotifiedAt: string | null; items: Array<{ id: number; status: string; totalMs: number; failedRequests: number; failedAssertions: number; createdAt: string; reason: string | null; statusCode: number | null }> }>(`/monitors/${encodeURIComponent(id)}/history?workspaceId=${encodeURIComponent(workspaceId)}`),
  updateMonitorPolicy: (id: string, workspaceId: string, policy: { runnerId: string | null; runnerTokenRef: string | null; failureThreshold: number; cooldownMinutes: number; notifyRecovery: boolean; maintenanceUntil: string | null }) => apiFetch<{ policy: unknown }>(`/monitors/${encodeURIComponent(id)}/policy/update?workspaceId=${encodeURIComponent(workspaceId)}`, { method: 'POST', body: JSON.stringify(policy) }),
  listMonitors: (workspaceId: string) =>
    apiFetch<{
      schedulerEnabled: boolean;
      items: Array<{
        id: string;
        workspaceId: string;
        collectionId: string;
        name: string;
        intervalMinutes: number;
        enabled: boolean;
        lastRunAt: string | null;
        lastStatus: string | null;
        nextRunAt: string | null;
        running: boolean;
        lastAlertStatus: string | null;
        kind: 'website' | 'api' | 'collection';
        displayUrl: string | null;
        version: number;
      }>;
    }>(`/monitors?workspaceId=${encodeURIComponent(workspaceId)}`),
  createMonitor: (payload: { workspaceId: string; collectionId: string; name: string; intervalMinutes: number; alertWebhookUrl?: string; notifyEmail?: boolean; policy?: { failureThreshold: number; cooldownMinutes: number; notifyRecovery: boolean } }) =>
    apiFetch<{ id: string }>('/monitors', { method: 'POST', body: JSON.stringify(payload) }),
  updateMonitorNotifications: (id: string, workspaceId: string, input: { expectedVersion: number; notifyEmail: boolean; alertWebhookUrl?: string | null }) => apiFetch<{ updated: boolean }>(`/monitors/${encodeURIComponent(id)}/notifications/update?workspaceId=${encodeURIComponent(workspaceId)}`, { method: 'POST', body: JSON.stringify(input) }),
  createHttpMonitor: (payload: { workspaceId: string; name: string; intervalMinutes: number; target: HttpMonitorInput; alertWebhookUrl?: string; notifyEmail: boolean; policy: { failureThreshold: number; cooldownMinutes: number; notifyRecovery: boolean } }) => apiFetch<{ id: string }>('/monitors/http', { method: 'POST', body: JSON.stringify(payload) }),
  updateMonitor: (id: string, workspaceId: string, input: { enabled: boolean; intervalMinutes: number; name: string; expectedVersion: number }) => apiFetch<{ updated: boolean }>(`/monitors/${encodeURIComponent(id)}/update?workspaceId=${encodeURIComponent(workspaceId)}`, { method: 'POST', body: JSON.stringify(input) }),
  triggerMonitor: (id: string, workspaceId: string) =>
    apiFetch<{ monitorId: string; summary: { status: string; passedRequests: number; totalRequests: number } }>(
      `/monitors/${encodeURIComponent(id)}/trigger?workspaceId=${encodeURIComponent(workspaceId)}`,
      { method: 'POST' },
    ),
  deleteMonitor: (id: string, workspaceId: string) =>
    apiFetch<{ deleted: boolean }>(
      `/monitors/${encodeURIComponent(id)}/remove?workspaceId=${encodeURIComponent(workspaceId)}`,
      { method: 'POST' },
    ),

  listRevisions: (requestId: string) =>
    apiFetch<{ items: Array<{ id: string; version: number; authorEmail: string; createdAt: string; snapshot: unknown }> }>(
      `/requests/${encodeURIComponent(requestId)}/revisions`,
    ),
  listComments: (requestId: string) =>
    apiFetch<{ items: Array<{ id: string; authorEmail: string; body: string; createdAt: string }> }>(
      `/requests/${encodeURIComponent(requestId)}/comments`,
    ),
  addComment: (requestId: string, body: string) =>
    apiFetch<{ id: string; authorEmail: string; body: string; createdAt: string }>(
      `/requests/${encodeURIComponent(requestId)}/comments`,
      { method: 'POST', body: JSON.stringify({ body }) },
    ),
  shareCollection: (
    collectionId: string,
    config?: {
      token?: string;
      branding?: { title?: string; logoUrl?: string; accentColor?: string; customCss?: string; footerText?: string };
      versions?: Array<{ version: string; label?: string; collectionId: string }>;
      hubCollectionIds?: string[];
    },
  ) =>
    apiFetch<{ token: string }>(`/collections/${encodeURIComponent(collectionId)}/share`, {
      method: 'POST',
      body: JSON.stringify(config ?? {}),
    }),
  inspectSse: (payload: { url: string; maxEvents?: number; timeoutMs?: number }) =>
    apiFetch<{ statusCode: number; events: Array<{ id?: string; event: string; data: string }> }>(
      '/protocols/sse',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  inspectWs: (payload: { url: string; messages?: string[]; timeoutMs?: number }) =>
    apiFetch<{ connected: boolean; messages: Array<{ direction: string; data: string; timestamp: string }> }>(
      '/protocols/ws',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  parseGrpcProto: (protoContent: string) =>
    apiFetch<{
      packageName: string;
      services: Array<{ name: string; methods: Array<{ name: string; inputType: string; outputType: string }> }>;
    }>('/protocols/grpc/parse', { method: 'POST', body: JSON.stringify({ proto: protoContent }) }),
  invokeGrpcUnary: (payload: { url: string; service: string; method: string; payload: string; timeoutMs?: number }) =>
    apiFetch<{ grpcStatus: string; responseText: string; headers: Record<string, string> }>(
      '/protocols/grpc/invoke',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  // --- P8-01: OpenAPI Spec Designer ---
  listManagedSecrets: (workspaceId: string) => apiFetch<{ configured: boolean; items: Array<{ id: string; name: string; scope: 'personal' | 'team'; reference: string; origins: string[]; version: number; updatedAt: string }> }>(`/workspaces/${encodeURIComponent(workspaceId)}/vault`),
  saveManagedSecret: (workspaceId: string, payload: { name: string; scope: 'personal' | 'team'; value: string; origins: string[] }) => apiFetch<{ saved: boolean }>(`/workspaces/${encodeURIComponent(workspaceId)}/vault`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteManagedSecret: (workspaceId: string, id: string) => apiFetch<{ deleted: boolean }>(`/workspaces/${encodeURIComponent(workspaceId)}/vault/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  resolveManagedSecrets: (workspaceId: string, references: string[], targetUrl: string, signal?: AbortSignal) => apiFetch<{ values: Array<{ reference: string; value: string }> }>(`/workspaces/${encodeURIComponent(workspaceId)}/vault/resolve`, { method: 'POST', body: JSON.stringify({ references, targetUrl }), signal }),
  getDesignRules: (workspaceId: string) => apiFetch<{ rules: { summarySeverity: 'off' | 'warning' | 'error'; operationIdSeverity: 'off' | 'warning' | 'error'; requireAuthentication: boolean; requireTags: boolean; requireHttps: boolean; requiredResponses: string[] } }>(`/workspaces/${encodeURIComponent(workspaceId)}/design-rules`),
  saveDesignRules: (workspaceId: string, rules: { summarySeverity: 'off' | 'warning' | 'error'; operationIdSeverity: 'off' | 'warning' | 'error'; requireAuthentication: boolean; requireTags: boolean; requireHttps: boolean; requiredResponses: string[] }) => apiFetch(`/workspaces/${encodeURIComponent(workspaceId)}/design-rules`, { method: 'PUT', body: JSON.stringify(rules) }),
  listSpecs: (workspaceId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        workspaceId: string;
        name: string;
        format: 'yaml' | 'json';
        content: string;
        version: number;
        updatedAt: string;
        updatedBy: string;
      }>;
    }>(`/specs?workspaceId=${encodeURIComponent(workspaceId)}`),
  createSpec: (payload: { workspaceId: string; name: string; format: 'yaml' | 'json'; content: string }) =>
    apiFetch<{ id: string; workspaceId: string; name: string; format: 'yaml' | 'json'; content: string; version: number }>(
      '/specs',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  updateSpec: (id: string, payload: { name?: string; format?: 'yaml' | 'json'; content?: string; expectedVersion?: number }) =>
    apiFetch<{ id: string; version: number }>(`/specs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSpec: (id: string) => apiFetch<{ deleted: boolean }>(`/specs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  validateSpec: (content: string) =>
    apiFetch<{
      valid: boolean;
      title: string;
      version: string;
      openApiVersion: string;
      servers: string[];
      schemas: Array<{ name: string; schema: unknown }>;
      endpoints: Array<{
        method: string;
        path: string;
        summary: string;
        description?: string;
        tags: string[];
        parameters: Array<{ name: string; in: string; required?: boolean; type?: string; description?: string }>;
        requestBodySchema?: unknown;
        responses: Array<{ status: string; description: string; schema?: unknown }>;
      }>;
      issues: Array<{ path: string; severity: 'error' | 'warning'; message: string }>;
    }>('/specs/validate', { method: 'POST', body: JSON.stringify({ content }) }),
  formatSpec: (content: string, format: 'yaml' | 'json') => apiFetch<{ content: string; format: 'yaml' | 'json' }>('/specs/format', { method: 'POST', body: JSON.stringify({ content, format }) }),
  getSpecBaseline: (id: string) => apiFetch<{ baseline: { version: number; content: string; approvedBy: string; approvedAt: string } | null }>(`/specs/${encodeURIComponent(id)}/baseline`),
  approveSpecBaseline: (id: string, expectedVersion: number) => apiFetch<{ version: number; content: string; approvedBy: string }>(`/specs/${encodeURIComponent(id)}/baseline`, { method: 'POST', body: JSON.stringify({ expectedVersion }) }),
  reviewSpec: (id: string, content: string) => apiFetch<{ comparable: boolean; message: string; gate?: { passed: boolean; attentionCount: number; errorCount: number }; baseline?: { kind: string; version: number; approvedBy?: string }; governance?: Array<{ path: string; rule: string; severity: string; message: string }>; affectedRequests?: Array<{ id: string; name: string; method: string; collectionId: string; hasAssertions: boolean }>; changes: Array<{ endpoint: string; kind: 'added' | 'removed' | 'changed'; attention: boolean; details: string[] }> }>(`/specs/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify({ content }) }),
  syncSpecToCollection: (id: string) =>
    apiFetch<{ collection: { id: string; name: string }; folderCount: number; requestCount: number }>(
      `/specs/${encodeURIComponent(id)}/sync-collection`,
      { method: 'POST' },
    ),
  generateSpecFromCollection: (collectionId: string, format: 'yaml' | 'json' = 'yaml') =>
    apiFetch<{ id: string; name: string; format: 'yaml' | 'json'; content: string }>(
      `/collections/${encodeURIComponent(collectionId)}/generate-spec`,
      { method: 'POST', body: JSON.stringify({ format }) },
    ),

  // --- P8-03: Full Client SDK Generation ---
  generateSdk: (collectionId: string, payload: { language: 'typescript' | 'python' | 'go'; packageName?: string }) =>
    apiFetch<{
      language: 'typescript' | 'python' | 'go';
      packageName: string;
      files: Array<{ path: string; content: string }>;
    }>(`/collections/${encodeURIComponent(collectionId)}/generate-sdk`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- P8-04: SAML 2.0 & SCIM 2.0 ---
  getSsoScimConfig: (orgId: string) =>
    apiFetch<{
      samlEnabled: boolean;
      idpEntityId: string;
      idpSsoUrl: string;
      idpCertPem: string;
      defaultRole: string;
      groupRoleMap: Record<string, string>;
      scimEnabled: boolean;
      scimBearerToken: string;
      spEntityId: string;
      acsUrl: string;
      metadataUrl: string;
      scimBaseUrl: string;
      scimGroups: Array<{ id: string; displayName: string; role: string; memberUserIds: string[] }>;
    }>(`/organisations/${encodeURIComponent(orgId)}/sso-scim`),
  updateSsoScimConfig: (
    orgId: string,
    payload: {
      samlEnabled: boolean;
      idpEntityId: string;
      idpSsoUrl: string;
      idpCertPem: string;
      defaultRole: string;
      groupRoleMap: Record<string, string>;
      scimEnabled: boolean;
      rotateScimToken?: boolean;
    },
  ) =>
    apiFetch<{ scimBearerToken: string; samlEnabled: boolean; scimEnabled: boolean }>(
      `/organisations/${encodeURIComponent(orgId)}/sso-scim`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),

  // --- P8-05: Two-Way Git Sync ---
  listGitSync: (workspaceId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        collectionId: string;
        provider: 'github' | 'gitlab' | 'bitbucket';
        repoUrl: string;
        branch: string;
        filePath: string;
        hasToken: boolean;
        lastSyncedAt?: string | null;
        lastCommitSha?: string | null;
      }>;
    }>(`/git-sync?workspaceId=${encodeURIComponent(workspaceId)}`),
  connectGitSync: (payload: {
    workspaceId: string;
    collectionId: string;
    provider: 'github' | 'gitlab' | 'bitbucket';
    repoUrl: string;
    branch: string;
    filePath: string;
    token: string;
  }) => apiFetch<{ id: string }>('/git-sync/connect', { method: 'POST', body: JSON.stringify(payload) }),
  deleteGitSync: (id: string) => apiFetch<{ deleted: boolean }>(`/git-sync/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  diffGitSync: (id: string) =>
    apiFetch<{
      diff: { added: number; removed: number; unchanged: number; hunks: Array<{ type: 'add' | 'remove' | 'context'; line: string }> };
    }>(`/git-sync/${encodeURIComponent(id)}/diff`, { method: 'POST' }),
  pushGitSync: (id: string, commitMessage?: string) =>
    apiFetch<{ syncedAt: string; commitSha?: string; remoteStatus: string }>(
      `/git-sync/${encodeURIComponent(id)}/push`,
      { method: 'POST', body: JSON.stringify({ commitMessage }) },
    ),
  pullGitSync: (id: string) =>
    apiFetch<{ syncedAt: string; updatedRequests: number }>(`/git-sync/${encodeURIComponent(id)}/pull`, {
      method: 'POST',
    }),
  createGitPullRequest: (id: string, payload: { title: string; baseBranch?: string; description?: string }) =>
    apiFetch<{ url?: string; number?: number; provider: string }>(
      `/git-sync/${encodeURIComponent(id)}/pull-request`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  // --- P8-06: Distributed Runners ---
  listRunners: (workspaceId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        name: string;
        region: string;
        endpointUrl: string;
        status: string;
        maxVUs: number;
        lastHeartbeatAt: string;
      }>;
    }>(`/runners?workspaceId=${encodeURIComponent(workspaceId)}`),
  registerRunner: (payload: { workspaceId: string; name: string; region: string; endpointUrl: string; maxVUs: number }) =>
    apiFetch<{ id: string }>('/runners/register', { method: 'POST', body: JSON.stringify(payload) }),
  deleteRunner: (id: string, workspaceId: string) =>
    apiFetch<{ deleted: boolean }>(`/runners/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(workspaceId)}`, {
      method: 'DELETE',
    }),

  // --- P8-08: mTLS Certificates & Local Tunnels ---
  listCertificates: (workspaceId: string) =>
    apiFetch<{
      items: Array<{ id: string; hostPattern: string; enabled: boolean; certPem?: string; createdAt: string }>;
    }>(`/certificates?workspaceId=${encodeURIComponent(workspaceId)}`),
  createCertificate: (payload: {
    workspaceId: string;
    hostPattern: string;
    certPem?: string;
    keyPem?: string;
    caPem?: string;
    pfxBase64?: string;
    passphrase?: string;
  }) => apiFetch<{ id: string }>('/certificates', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCertificate: (id: string, workspaceId: string) =>
    apiFetch<{ deleted: boolean }>(`/certificates/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(workspaceId)}`, {
      method: 'DELETE',
    }),
  listTunnels: (workspaceId: string) =>
    apiFetch<{
      items: Array<{ id: string; name: string; localTarget: string; token: string; status: string; lastHeartbeatAt: string }>;
    }>(`/tunnels?workspaceId=${encodeURIComponent(workspaceId)}`),
  registerTunnel: (payload: { workspaceId: string; name: string; localTarget: string }) =>
    apiFetch<{ id: string; token: string; localTarget: string }>('/tunnels/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTunnel: (id: string) => apiFetch<{ deleted: boolean }>(`/tunnels/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // --- P8-09: Org Governance Policy & Analytics ---
  getOrgGovernancePolicy: (orgId: string) =>
    apiFetch<{
      requireAuth: boolean;
      requireDescriptions: boolean;
      requireHttps: boolean;
      namingConvention: 'any' | 'kebab-case' | 'Title Case';
      minScore: number;
    }>(`/organisations/${encodeURIComponent(orgId)}/governance-policy`),
  updateOrgGovernancePolicy: (
    orgId: string,
    payload: {
      requireAuth: boolean;
      requireDescriptions: boolean;
      requireHttps: boolean;
      namingConvention: 'any' | 'kebab-case' | 'Title Case';
      minScore: number;
    },
  ) =>
    apiFetch<{ minScore: number }>(`/organisations/${encodeURIComponent(orgId)}/governance-policy`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getOrgAnalytics: (orgId: string) =>
    apiFetch<{
      organisationId: string;
      policy: { minScore: number };
      totals: {
        workspaces: number;
        members: number;
        collections: number;
        requests: number;
        environments: number;
        monitors: number;
        specs: number;
        runs: number;
        passedRuns: number;
        failedRuns: number;
        avgLatencyMs: number;
        avgGovernanceScore: number;
      };
      collectionScores: Array<{
        collectionId: string;
        collectionName: string;
        workspaceName: string;
        requestCount: number;
        score: number;
        compliant: boolean;
        issueCount: number;
      }>;
    }>(`/organisations/${encodeURIComponent(orgId)}/analytics`),

  // --- P9-01: HTTP Traffic Capture Proxy ---
  listCaptureSessions: (workspaceId: string) =>
    apiFetch<{
      items: Array<{
        id: string;
        port: number;
        running: boolean;
        startedAt: string;
        stoppedAt?: string;
        exchanges: Array<{
          id: string;
          method: string;
          url: string;
          statusCode: number;
          durationMs: number;
          capturedAt: string;
        }>;
      }>;
    }>(`/proxy/capture/sessions?workspaceId=${encodeURIComponent(workspaceId)}`),
  startCaptureSession: (workspaceId: string, port = 0) =>
    apiFetch<{ id: string; port: number; running: boolean }>('/proxy/capture/start', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, port }),
    }),
  stopCaptureSession: (id: string) =>
    apiFetch<{ id: string; running: boolean }>(`/proxy/capture/${encodeURIComponent(id)}/stop`, { method: 'POST' }),
  importCaptureSession: (id: string, collectionName?: string) =>
    apiFetch<{ collection: { id: string; name: string }; importedCount: number }>(
      `/proxy/capture/${encodeURIComponent(id)}/import`,
      { method: 'POST', body: JSON.stringify({ collectionName }) },
    ),

  // --- P9-03: Static Docs Export & Custom Domain ---
  registerDocsDomain: (collectionId: string, customDomain: string, token: string) =>
    apiFetch<{ customDomain: string; token: string }>(
      `/collections/${encodeURIComponent(collectionId)}/docs-domain`,
      { method: 'POST', body: JSON.stringify({ customDomain, token }) },
    ),
  exportStaticDocs: (collectionId: string, opts?: { title?: string; accentColor?: string; logoUrl?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.title) qs.set('title', opts.title);
    if (opts?.accentColor) qs.set('accentColor', opts.accentColor);
    if (opts?.logoUrl) qs.set('logoUrl', opts.logoUrl);
    return apiFetch<{ filename: string; html: string }>(
      `/collections/${encodeURIComponent(collectionId)}/export-static-docs?${qs.toString()}`,
    );
  },

  // --- P9-04: AI Assistant ---
  aiGenerate: (payload: {
    mode: 'request' | 'tests' | 'openapi' | 'debug';
    prompt: string;
    apiKey?: string;
    model?: string;
    diagnostics?: { previousSuccess?: { statusCode: number; totalMs: number; byteCount: number; executionMode: RunResult['executionMode'] }; method: string; executionMode: RunResult['executionMode']; statusCode: number | null; errorCode?: string; errorCategory?: string; localTarget: boolean; hasAuth: boolean; verifyTls: boolean; timeoutMs: number; totalMs: number; failedAssertions: number };
  }, signal?: AbortSignal) =>
    apiFetch<{
      mode: 'request' | 'tests' | 'openapi' | 'debug';
      provider: string;
      warning?: string;
      output: string;
      requestDraft?: { name: string; method: string; urlTemplate: string; bodyRaw?: string };
    }>('/ai/generate', { method: 'POST', body: JSON.stringify(payload), signal }),

  // --- P9-05: Runner HTML & JUnit Reports ---
  exportRunReport: (payload: { format: 'html' | 'junit'; suiteName: string; summary: unknown }) =>
    apiFetch<{ format: string; filename: string; mimeType: string; content: string }>('/runs/export-report', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- P9-06: SAML Lookup & Login ---
  lookupSamlOrg: (orgId: string) =>
    apiFetch<{ orgId: string; samlEnabled: boolean; idpSsoUrl: string; acsUrl: string }>(
      `/auth/saml/lookup?orgId=${encodeURIComponent(orgId)}`,
    ),
  loginSamlAcs: (orgId: string, SAMLResponse: string) =>
    apiFetch<{ token: string; user: { id: string; email: string; displayName: string; organisationId: string; role: string } }>(
      `/auth/saml/acs/${encodeURIComponent(orgId)}`,
      { method: 'POST', body: JSON.stringify({ SAMLResponse }) },
    ),

  // --- P10-01: Multi-Env Side-by-Side Runner (Opt-In) ---
  runMultiEnv: (payload: {
    workspaceId: string;
    request: RequestDefinition;
    environmentIds: string[];
    globalVariables: Environment['variables'];
  }, signal?: AbortSignal) =>
    apiFetch<{
      requestName: string;
      consistentStatus: boolean;
      results: Array<{
        environmentId: string;
        environmentName: string;
        status: string;
        statusCode: number | null;
        statusText: string;
        totalMs: number;
        byteCount: number;
        bodyText: string | null;
        truncated?: boolean;
        error: string | null;
      }>;
    }>('/runs/multi-env', { method: 'POST', body: JSON.stringify(payload), signal }),

  // --- P10-02: Collection Variable Dependency Graph ---
  getCollectionDependencyGraph: (collectionId: string) =>
    apiFetch<{
      collectionId: string;
      collectionName: string;
      nodes: Array<{ requestId: string; name: string; method: string; produces: string[]; consumes: string[] }>;
      edges: Array<{ fromRequestId: string; toRequestId: string; variable: string }>;
      orphanedConsumers: Array<{ variable: string; requestIds: string[] }>;
    }>(`/collections/${encodeURIComponent(collectionId)}/dependency-graph`),

  // --- P10-05: Chaos Mocks & Webhook Replay ---
  replayWebhookEvent: (token: string, eventId: string, targetUrl: string) =>
    apiFetch<{ statusCode: number; durationMs: number; responseText: string }>(
      `/hooks/${encodeURIComponent(token)}/replay`,
      { method: 'POST', body: JSON.stringify({ eventId, targetUrl }) },
    ),
  getMockChaos: (workspaceId: string) =>
    apiFetch<{ enabled: boolean; delayMs: number; failRate: number; statusCode: number }>(
      `/mocks/chaos?workspaceId=${encodeURIComponent(workspaceId)}`,
    ),
  setMockChaos: (payload: { workspaceId: string; enabled: boolean; delayMs: number; failRate: number; statusCode: number }) =>
    apiFetch<{ enabled: boolean; delayMs: number; failRate: number; statusCode: number }>(
      '/mocks/chaos',
      { method: 'POST', body: JSON.stringify(payload) },
    ),
};

export function validateRequestTarget(method: string, urlTemplate: string): string | null {
  const trimmedMethod = method.trim();
  if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(trimmedMethod)) {
    return `Invalid HTTP method "${method}".`;
  }
  const trimmedUrl = urlTemplate.trim();
  if (!trimmedUrl) {
    return 'Request URL is required.';
  }
  const probe = trimmedUrl.replace(/\{\{\s*\$?[a-zA-Z0-9_.-]+\s*\}\}/g, 'placeholder');
  const candidate = probe.startsWith('placeholder') ? `https://${probe}` : probe;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `Unsupported URL protocol "${parsed.protocol}". Use http:// or https://.`;
    }
  } catch {
    return 'Malformed URL. Enter a valid http:// or https:// URL.';
  }
  return null;
}

export async function executeBrowserDirect(
  req: RequestDefinition,
  envVars: Array<{ key: string; value: string; enabled: boolean; localOverride?: string }>,
  signal: AbortSignal,
): Promise<RunResult> {
  const startedAt = new Date().toISOString();
  const start = performance.now();
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), req.settings.timeoutMs);
  const requestSignal = AbortSignal.any([signal, timeoutController.signal]);
  const varMap = new Map(envVars.filter((v) => v.enabled).map((v) => [v.key, v.localOverride || v.value]));
  const resolveDynamic = (key: string): string | null => {
    if (key === '$timestamp') return Math.floor(Date.now() / 1000).toString();
    if (key === '$isoTimestamp') return new Date().toISOString();
    if (key === '$guid' || key === '$uuid' || key === '$randomUUID') return safeUuid();
    if (key === '$randomInt') return Math.floor(Math.random() * 1001).toString();
    if (key === '$randomEmail') return `user_${safeUuid().slice(0, 8)}@example.com`;
    if (key === '$randomBoolean') return Math.random() < 0.5 ? 'true' : 'false';
    if (key === '$randomHexColor') return `#${safeUuid().replace(/-/g, '').slice(0, 6)}`;
    return null;
  };
  const resolveVar = (key: string, stack: string[] = []): string => {
    if (stack.includes(key)) {
      throw new Error(`VARIABLE_CYCLE: Cyclic variable reference "${[...stack, key].join(' -> ')}"`);
    }
    const raw = varMap.get(key);
    if (raw === undefined) {
      const dyn = resolveDynamic(key);
      if (dyn !== null) return dyn;
      throw new Error(`VARIABLE_UNRESOLVED: Unresolved variable "{{${key}}}"`);
    }
    return raw.replace(/\{\{\s*(\$?[a-zA-Z0-9_.-]+)\s*\}\}/g, (_, nested: string) =>
      resolveVar(nested, [...stack, key]),
    );
  };
  const resolveStr = (s: string) =>
    s.replace(/\{\{\s*(\$?[a-zA-Z0-9_.-]+)\s*\}\}/g, (_, k: string) => resolveVar(k));

  try {
    const resolvedUrl = new URL(resolveStr(req.urlTemplate));
    const extraPairs = req.queryParams
      .filter((q) => q.enabled && q.key)
      .map((q) => `${encodeURIComponent(resolveStr(q.key))}=${encodeURIComponent(resolveStr(q.value))}`);
    if (extraPairs.length > 0) {
      const existingSearch = resolvedUrl.search.startsWith('?') ? resolvedUrl.search.slice(1) : '';
      resolvedUrl.search = `?${[existingSearch, ...extraPairs].filter(Boolean).join('&')}`;
    }
    const headers = new Headers();
    for (const h of req.headers) {
      if (h.enabled && h.key) headers.append(resolveStr(h.key), resolveStr(h.value));
    }
    if (req.auth.type === 'bearer' && req.auth.token) {
      headers.set('Authorization', `${req.auth.prefix || 'Bearer'} ${resolveStr(req.auth.token)}`);
    } else if (req.auth.type === 'basic') {
      headers.set(
        'Authorization',
        `Basic ${btoa(`${resolveStr(req.auth.username)}:${resolveStr(req.auth.password)}`)}`,
      );
    } else if (req.auth.type === 'apikey' && req.auth.key) {
      if (req.auth.in === 'header') headers.set(resolveStr(req.auth.key), resolveStr(req.auth.value));
      else resolvedUrl.searchParams.append(resolveStr(req.auth.key), resolveStr(req.auth.value));
    } else if (req.auth.type === 'oauth2' && req.auth.accessToken) {
      headers.set('Authorization', `${req.auth.headerPrefix || 'Bearer'} ${resolveStr(req.auth.accessToken)}`);
    }

    let body: BodyInit | undefined;
    if (req.body.mode === 'raw') {
      const mimeByLang: Record<string, string> = {
        json: 'application/json',
        xml: 'application/xml',
        html: 'text/html',
        javascript: 'application/javascript',
        text: 'text/plain',
      };
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', mimeByLang[req.body.language] ?? 'text/plain');
      }
      body = resolveStr(req.body.raw);
    } else if (req.body.mode === 'urlencoded') {
      const p = new URLSearchParams();
      for (const e of req.body.entries) {
        if (e.enabled && e.key) p.append(resolveStr(e.key), resolveStr(e.value));
      }
      body = p;
    } else if (req.body.mode === 'multipart') {
      const fd = new FormData();
      for (const e of req.body.entries) {
        if (!e.enabled || !e.key) continue;
        const key = resolveStr(e.key);
        if (e.fieldType === 'text') {
          const val = resolveStr(e.value);
          if (e.contentType) {
            fd.append(key, new Blob([val], { type: e.contentType }));
          } else {
            fd.append(key, val);
          }
        } else {
          const raw = e.contentBase64 ? Uint8Array.from(atob(e.contentBase64), (c) => c.charCodeAt(0)) : new Uint8Array(0);
          const blob = new Blob([raw], { type: e.mimeType || 'application/octet-stream' });
          fd.append(key, blob, resolveStr(e.fileName || 'upload.bin'));
        }
      }
      headers.delete('Content-Type');
      body = fd;
    } else if (req.body.mode === 'binary') {
      const raw = req.body.contentBase64
        ? Uint8Array.from(atob(req.body.contentBase64), (c) => c.charCodeAt(0))
        : new Uint8Array(0);
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', req.body.mimeType || 'application/octet-stream');
      }
      body = raw;
    } else if (req.body.mode === 'graphql') {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      body = JSON.stringify({
        query: resolveStr(req.body.query),
        variables: JSON.parse(resolveStr(req.body.variables || '{}')),
      });
    }

    const res = await fetch(resolvedUrl.toString(), {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method.toUpperCase()) ? undefined : body,
      signal: requestSignal,
      redirect: req.settings.followRedirects ? 'follow' : 'error',
      credentials: req.settings.sendCookies ? 'same-origin' : 'omit',
    });
    const contentType = res.headers.get('content-type');
    const isText =
      !contentType ||
      /text\/|json|xml|javascript|x-www-form-urlencoded/i.test(contentType);
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const text = isText ? new TextDecoder().decode(bytes) : null;
    let bodyBase64: string | null = null;
    if (!isText) {
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]!);
      }
      bodyBase64 = btoa(binary);
    }
    const resHeaders: Array<{ name: string; value: string }> = [];
    res.headers.forEach((value, name) => resHeaders.push({ name, value }));

    return {
      runId: `browser-${Date.now()}`,
      requestId: req.id,
      executionMode: 'browser-direct',
      status: 'completed',
      statusCode: res.status,
      statusText: res.statusText,
      headers: resHeaders,
      cookies: [],
      bodyText: text,
      bodyBase64,
      contentType,
      byteCount: bytes.byteLength,
      truncated: false,
      timings: {
        totalMs: performance.now() - start,
        dnsMs: null,
        connectMs: null,
        tlsMs: null,
        ttfbMs: null,
        downloadMs: null,
      },
      assertions: [],
      consoleOutput: [],
      error: null,
      startedAt,
      finishedAt: new Date().toISOString(),
    };
  } catch (err) {
    const isAbort = signal.aborted;
    const isTimeout = !isAbort && timeoutController.signal.aborted;
    const errMsg = err instanceof Error ? err.message : String(err);
    const isVarErr = errMsg.startsWith('VARIABLE_CYCLE:') || errMsg.startsWith('VARIABLE_UNRESOLVED:');
    return {
      runId: `browser-${Date.now()}`,
      requestId: req.id,
      executionMode: 'browser-direct',
      status: isAbort ? 'cancelled' : 'failed',
      statusCode: null,
      statusText: '',
      headers: [],
      cookies: [],
      bodyText: null,
      bodyBase64: null,
      contentType: null,
      byteCount: 0,
      truncated: false,
      timings: {
        totalMs: performance.now() - start,
        dnsMs: null,
        connectMs: null,
        tlsMs: null,
        ttfbMs: null,
        downloadMs: null,
      },
      assertions: [],
      consoleOutput: [],
      error: isAbort
        ? { category: 'cancelled', code: 'ABORTED', message: 'Request cancelled' }
        : isTimeout
          ? { category: 'timeout', code: 'TIMEOUT', message: `Request timed out after ${req.settings.timeoutMs}ms` }
          : isVarErr
            ? {
              category: 'variable',
              code: errMsg.startsWith('VARIABLE_CYCLE:') ? 'VARIABLE_CYCLE' : 'VARIABLE_UNRESOLVED',
              message: errMsg.replace(/^VARIABLE_(CYCLE|UNRESOLVED):\s*/, ''),
            }
            : {
              category: 'transport',
              code: 'BROWSER_FETCH_CORS_OR_NETWORK',
              message: `${errMsg} — Browser Direct is subject to CORS and local-network permissions. Check the API’s CORS settings and browser permissions. Backend Runner is an option for public APIs; a hosted runner cannot reach your computer’s localhost.`,
            },
      startedAt,
      finishedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
  }
}
