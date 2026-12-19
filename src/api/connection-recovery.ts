import type { QueryClient } from '@tanstack/react-query';
import { ApiClientError, getSessionToken } from './client.js';

const WORKSPACE_READS = new Set(['workspace-tree', 'environments', 'history']);

export async function recoverWorkspaceConnection(client: QueryClient, token: string, workspaceId: string): Promise<void> {
  if (getSessionToken() !== token) return;
  await client.refetchQueries({
    type: 'active',
    predicate: query => {
      const [kind, scope] = query.queryKey;
      const currentScope = (kind === 'me' || kind === 'workspaces') || (WORKSPACE_READS.has(String(kind)) && scope === workspaceId);
      const error = query.state.error;
      return currentScope && query.queryKey.includes(token) && query.state.status === 'error' && error instanceof ApiClientError &&
        (error.status === 0 || error.status === 408 || error.status >= 500);
    },
  }, { cancelRefetch: false });
}
