export const API_TEMPLATES = [
  { id: 'local-health', name: 'Local API health checks', description: 'A health endpoint and readiness check for a development server.', authenticated: false, operations: [{ method: 'GET', path: '/health', name: 'Health check' }, { method: 'GET', path: '/ready', name: 'Readiness check' }] },
  { id: 'resource-crud', name: 'Resource CRUD', description: 'List, create, read, update and delete an item. Adapt paths and example bodies to your API.', authenticated: false, operations: [{ method: 'GET', path: '/items', name: 'List items' }, { method: 'POST', path: '/items', name: 'Create item' }, { method: 'GET', path: '/items/{id}', name: 'Get item' }, { method: 'PATCH', path: '/items/{id}', name: 'Update item' }, { method: 'DELETE', path: '/items/{id}', name: 'Delete item' }] },
  { id: 'bearer-auth', name: 'Bearer-protected API', description: 'A current-user endpoint and protected resource list with inherited bearer authentication.', authenticated: true, operations: [{ method: 'GET', path: '/me', name: 'Current user' }, { method: 'GET', path: '/items', name: 'Protected items' }] },
];
export function buildTemplateContent(id: string, baseUrl: string): string {
  const template = API_TEMPLATES.find(item => item.id === id);
  if (!template) throw new Error('Choose an available template.');
  let url: URL;
  try { url = new URL(baseUrl); } catch { throw new Error('Enter an absolute HTTP or HTTPS base URL, including the port if needed.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Use an HTTP or HTTPS base URL without credentials, a query, or a fragment.');
  const paths: Record<string, Record<string, unknown>> = {};
  for (const operation of template.operations) {
    const body = ['POST', 'PATCH'].includes(operation.method);
    const status = operation.method === 'POST' ? '201' : operation.method === 'DELETE' ? '204' : '200';
    (paths[operation.path] ??= {})[operation.method.toLowerCase()] = {
      summary: operation.name,
      parameters: operation.path.includes('{id}') ? [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: '1' }] : [],
      ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] }, example: { name: 'Example item' } } } } } : {}),
      responses: { [status]: { description: operation.method === 'DELETE' ? 'Deleted' : 'Successful response' }, ...(template.authenticated ? { '401': { description: 'Authentication required' }, '403': { description: 'Access denied' } } : {}) },
    };
  }
  return JSON.stringify({ openapi: '3.1.0', info: { title: template.name, version: '1.0.0', description: template.description }, servers: [{ url: baseUrl.replace(/\/+$/, '') }], paths, ...(template.authenticated ? { security: [{ bearerAuth: [] }], components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } } } : {}) }, null, 2);
}
