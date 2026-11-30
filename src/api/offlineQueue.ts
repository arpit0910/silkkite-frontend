export interface QueuedSyncOperation {
  operationId: string;
  idempotencyKey: string;
  entityType: 'collection' | 'folder' | 'request' | 'environment';
  entityId: string;
  action: 'upsert' | 'delete';
  baseRevision: number;
  payload: Record<string, unknown>;
  timestamp: string;
}

const STORAGE_KEY = 'pp_offline_sync_queue';
const memoryFallback = new Map<string, QueuedSyncOperation[]>();

export function loadOfflineQueue(workspaceId: string): QueuedSyncOperation[] {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(`${STORAGE_KEY}:${workspaceId}`);
      return raw ? (JSON.parse(raw) as QueuedSyncOperation[]) : [];
    } catch {
      return [];
    }
  }
  return memoryFallback.get(workspaceId) ?? [];
}

function saveOfflineQueue(workspaceId: string, items: QueuedSyncOperation[]): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(`${STORAGE_KEY}:${workspaceId}`, JSON.stringify(items));
      return;
    } catch {
      // ignore quota errors
    }
  }
  memoryFallback.set(workspaceId, items);
}

export function enqueueOfflineOperation(workspaceId: string, op: QueuedSyncOperation): void {
  const existing = loadOfflineQueue(workspaceId);
  if (existing.some((item) => item.idempotencyKey === op.idempotencyKey)) return;
  saveOfflineQueue(workspaceId, [...existing, op]);
}

export async function flushOfflineQueue(
  workspaceId: string,
  pushFn: (
    workspaceId: string,
    operations: QueuedSyncOperation[],
  ) => Promise<{
    applied: string[];
    conflicts: Array<{ entityId: string; serverVersion: number; serverState?: unknown }>;
  }>,
): Promise<{
  flushed: number;
  conflicts: Array<{ entityId: string; serverVersion: number; serverState?: unknown }>;
}> {
  const pending = loadOfflineQueue(workspaceId);
  if (pending.length === 0) return { flushed: 0, conflicts: [] };
  const result = await pushFn(workspaceId, pending);
  const appliedSet = new Set(result.applied);
  const remaining = pending.filter((op) => !appliedSet.has(op.operationId));
  saveOfflineQueue(workspaceId, remaining);
  return { flushed: result.applied.length, conflicts: result.conflicts };
}
