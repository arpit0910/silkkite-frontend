import { z } from 'zod';

export const RoleSchema = z.enum(['OWNER', 'ADMIN', 'EDITOR', 'TESTER', 'VIEWER']);
export type Role = z.infer<typeof RoleSchema>;

export const ProtocolSchema = z.enum(['http', 'graphql', 'websocket', 'sse', 'grpc']);
export type Protocol = z.infer<typeof ProtocolSchema>;

export const KeyValueEntrySchema = z.object({
  id: z.string().min(1),
  key: z.string(),
  value: z.string(),
  enabled: z.boolean().default(true),
  description: z.string().optional(),
});
export type KeyValueEntry = z.infer<typeof KeyValueEntrySchema>;

export const MultipartFieldSchema = z.discriminatedUnion('fieldType', [
  z.object({
    id: z.string().min(1),
    fieldType: z.literal('text'),
    key: z.string(),
    value: z.string(),
    enabled: z.boolean().default(true),
    contentType: z.string().optional(),
    description: z.string().optional(),
  }),
  z.object({
    id: z.string().min(1),
    fieldType: z.literal('file'),
    key: z.string(),
    fileName: z.string(),
    filePath: z.string().optional(),
    contentBase64: z.string().optional(),
    mimeType: z.string().optional(),
    enabled: z.boolean().default(true),
    description: z.string().optional(),
  }),
]);
export type MultipartField = z.infer<typeof MultipartFieldSchema>;

export const RawLanguageSchema = z.enum(['json', 'xml', 'text', 'html', 'javascript']);
export type RawLanguage = z.infer<typeof RawLanguageSchema>;

export const BodyConfigSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('none') }),
  z.object({
    mode: z.literal('raw'),
    language: RawLanguageSchema.default('json'),
    raw: z.string().default(''),
  }),
  z.object({
    mode: z.literal('urlencoded'),
    entries: z.array(KeyValueEntrySchema).default([]),
  }),
  z.object({
    mode: z.literal('multipart'),
    entries: z.array(MultipartFieldSchema).default([]),
  }),
  z.object({
    mode: z.literal('binary'),
    fileName: z.string().default(''),
    filePath: z.string().optional(),
    contentBase64: z.string().optional(),
    mimeType: z.string().default('application/octet-stream'),
  }),
  z.object({
    mode: z.literal('graphql'),
    query: z.string().default(''),
    variables: z.string().default('{}'),
  }),
]);
export type BodyConfig = z.infer<typeof BodyConfigSchema>;

export const AuthConfigSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('inherit') }),
  z.object({ type: z.literal('none') }),
  z.object({
    type: z.literal('basic'),
    username: z.string().default(''),
    password: z.string().default(''),
  }),
  z.object({
    type: z.literal('bearer'),
    token: z.string().default(''),
    prefix: z.string().default('Bearer'),
  }),
  z.object({
    type: z.literal('apikey'),
    key: z.string().default(''),
    value: z.string().default(''),
    in: z.enum(['header', 'query']).default('header'),
  }),
  z.object({
    type: z.literal('oauth2'),
    grantType: z.enum(['authorization_code_pkce', 'client_credentials']).default('authorization_code_pkce'),
    accessToken: z.string().default(''),
    tokenUrl: z.string().default(''),
    authorizationUrl: z.string().default(''),
    clientId: z.string().default(''),
    clientSecretRef: z.string().optional(),
    scope: z.string().default(''),
    headerPrefix: z.string().default('Bearer'),
  }),
  z.object({
    type: z.literal('awsv4'),
    accessKeyId: z.string().default(''),
    secretAccessKey: z.string().default(''),
    sessionToken: z.string().default(''),
    region: z.string().default('us-east-1'),
    service: z.string().default('execute-api'),
  }),
  z.object({
    type: z.literal('oauth1'),
    consumerKey: z.string().default(''),
    consumerSecret: z.string().default(''),
    token: z.string().default(''),
    tokenSecret: z.string().default(''),
  }),
  z.object({
    type: z.literal('digest'),
    username: z.string().default(''),
    password: z.string().default(''),
    challengeHeader: z.string().default(''),
  }),
  z.object({
    type: z.literal('ntlm'),
    username: z.string().default(''),
    password: z.string().default(''),
    domain: z.string().default(''),
    workstation: z.string().default(''),
  }),
  z.object({
    type: z.literal('hawk'),
    authId: z.string().default(''),
    authKey: z.string().default(''),
    algorithm: z.enum(['sha256', 'sha1']).default('sha256'),
  }),
]);
export type AuthConfig = z.infer<typeof AuthConfigSchema>;

export const ScriptBlockSchema = z.object({
  code: z.string().default(''),
  approved: z.boolean().default(true),
  importedFrom: z.string().optional(),
});

export const RequestScriptsSchema = z.object({
  preRequest: ScriptBlockSchema.default({ code: '', approved: true }),
  postResponse: ScriptBlockSchema.default({ code: '', approved: true }),
});

export const RequestSettingsSchema = z.object({
  timeoutMs: z.number().int().min(100).max(600_000).default(30_000),
  followRedirects: z.boolean().default(true),
  maxRedirects: z.number().int().min(0).max(50).default(10),
  verifyTls: z.boolean().default(true),
  decompress: z.boolean().default(true),
  maxResponseBytes: z.number().int().min(1024).max(104_857_600).default(52_428_800),
  preserveHeaderOrder: z.boolean().default(false),
  engine: z.enum(['auto', 'undici', 'node-http']).default('auto'),
  sendCookies: z.boolean().default(true),
  storeCookies: z.boolean().default(true),
  forwardAuthOnCrossOriginRedirect: z.boolean().default(false),
  retryCount: z.number().int().min(0).max(5).optional(),
  retryDelayMs: z.number().int().min(100).max(30_000).optional(),
});

export const RequestDefinitionSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  collectionId: z.string().min(1).nullable().default(null),
  folderId: z.string().nullable().default(null),
  name: z.string().min(1).max(200),
  protocol: ProtocolSchema.default('http'),
  method: z.string().min(1).max(32).default('GET'),
  urlTemplate: z.string().default(''),
  queryParams: z.array(KeyValueEntrySchema).default([]),
  headers: z.array(KeyValueEntrySchema).default([]),
  auth: AuthConfigSchema.default({ type: 'inherit' }),
  body: BodyConfigSchema.default({ mode: 'none' }),
  scripts: RequestScriptsSchema.default({
    preRequest: { code: '', approved: true },
    postResponse: { code: '', approved: true },
  }),
  settings: RequestSettingsSchema.prefault({}),
  documentation: z.string().default(''),
  sortOrder: z.number().int().default(0),
  version: z.number().int().min(1).default(1),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type RequestDefinition = z.infer<typeof RequestDefinitionSchema>;

export interface Folder {
  id: string;
  workspaceId: string;
  collectionId: string;
  parentFolderId: string | null;
  name: string;
  description: string;
  auth: AuthConfig;
  scripts: z.infer<typeof RequestScriptsSchema>;
  sortOrder: number;
  version: number;
}

export interface Collection {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  auth: AuthConfig;
  scripts: z.infer<typeof RequestScriptsSchema>;
  variables: Array<{
    id: string;
    key: string;
    value: string;
    enabled: boolean;
    isSecret: boolean;
    secretRef?: string;
  }>;
  sortOrder: number;
  version: number;
  isJoined?: boolean;
}

export interface VariableEntry {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  isSecret: boolean;
  secretRef?: string;
  localOverride?: string;
  description?: string;
}

export interface Environment {
  id: string;
  workspaceId: string;
  name: string;
  variables: VariableEntry[];
  isActive: boolean;
  version: number;
}

export interface Workspace {
  id: string;
  organisationId: string;
  projectId: string;
  name: string;
  visibility: 'private' | 'team' | 'organisation';
  defaultAuth: AuthConfig;
  version: number;
}

export type ExecutionMode =
  | 'browser-direct'
  | 'backend-runner'
  | 'local-agent'
  | 'remote-runner'
  | 'cli';

export interface RunResult {
  runId: string;
  requestId?: string;
  executionMode: ExecutionMode;
  status: 'completed' | 'failed' | 'cancelled';
  statusCode: number | null;
  statusText: string;
  headers: Array<{ name: string; value: string }>;
  cookies: Array<{ name: string; value: string; domain?: string; path?: string }>;
  bodyText: string | null;
  bodyBase64: string | null;
  contentType: string | null;
  byteCount: number;
  truncated: boolean;
  timings: {
    totalMs: number;
    dnsMs: number | null;
    connectMs: number | null;
    tlsMs: number | null;
    ttfbMs: number | null;
    downloadMs: number | null;
  };
  assertions: Array<{ id: string; name: string; passed: boolean; error?: string; durationMs: number }>;
  consoleOutput: string[];
  visualizer?: { template: string; data?: unknown };
  error: { category: string; code: string; message: string } | null;
  redactedRequest?: { method: string; url: string; headers: KeyValueEntry[] };
  startedAt: string;
  finishedAt: string;
}

export interface ExecuteRequestPayload {
  request: RequestDefinition;
  environmentId?: string;
  environmentVariables: VariableEntry[];
  collectionVariables: VariableEntry[];
  globalVariables: VariableEntry[];
  iterationData: Record<string, string>;
  executionMode: ExecutionMode;
}

export interface ApiError {
  code: string;
  message: string;
  requestId: string;
  serverRevision?: number;
  serverState?: unknown;
  fieldErrors?: Array<{ field: string; message: string }>;
}

export interface OrgMember {
  id: string;
  organisationId: string;
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  organisationId: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
