import type { AuthConfig, Collection, Environment, Folder, RequestDefinition } from '../contracts/index.js';

type ImportPreview = {
  collection?: Collection;
  environment?: Environment;
  folders: Folder[];
  requests: RequestDefinition[];
};

/** Import-local guidance only: workspace environments and runtime scripts may supply values. */
export function getImportReadiness(preview: ImportPreview) {
  const referenced = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
        const key = match[1]!.trim();
        if (key && !key.startsWith('$')) referenced.add(key);
      }
    } else if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry?.enabled !== false) collect(entry);
      }
    } else if (value && typeof value === 'object') {
      for (const entry of Object.values(value)) collect(entry);
    }
  };
  const variables = [...(preview.collection?.variables ?? []), ...(preview.environment?.variables ?? [])];
  const provided = new Set(variables.filter((v) => v.enabled && (v.value.trim() || v.secretRef)).map((v) => v.key));
  for (const variable of variables) if (variable.enabled) collect(variable.value);
  collect(preview.collection?.auth);
  for (const folder of preview.folders) collect(folder.auth);
  const folders = new Map(preview.folders.map((folder) => [folder.id, folder]));
  let authenticatedRequests = 0;
  for (const request of preview.requests) {
    collect(request.urlTemplate);
    collect(request.queryParams);
    collect(request.headers);
    collect(request.auth);
    collect(request.body);
    let auth: AuthConfig = request.auth;
    let folderId = request.folderId;
    const visited = new Set<string>();
    while (auth.type === 'inherit' && folderId && !visited.has(folderId)) {
      visited.add(folderId);
      const folder = folders.get(folderId);
      if (!folder) break;
      auth = folder.auth;
      folderId = folder.parentFolderId;
    }
    if (auth.type === 'inherit') auth = preview.collection?.auth ?? { type: 'none' };
    if (auth.type !== 'none' && auth.type !== 'inherit') authenticatedRequests++;
  }
  return {
    variablesToConfigure: [...referenced].filter((key) => !provided.has(key)).sort(),
    authenticatedRequests,
  };
}
