import { RequestDefinitionSchema, type RequestDefinition } from '../contracts/index.js';
type RecoveryDraft = { request: RequestDefinition; savedAt: string };
const prefix = 'silkkite:recovery:';
const keyFor = (owner: string) => { if (!owner.trim()) throw new Error('An owner is required'); return prefix + encodeURIComponent(owner); };
export function listRecoveryDrafts(owner: string): RecoveryDraft[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(keyFor(owner)) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is RecoveryDraft => Boolean(item && typeof item.savedAt === 'string' && Number.isFinite(Date.parse(item.savedAt)) && RequestDefinitionSchema.safeParse(item.request).success)).slice(0, 20);
  } catch { return []; }
}
export function saveRecoveryDraft(owner: string, request: RequestDefinition): boolean {
  try {
    if (!RequestDefinitionSchema.safeParse(request).success) return false;
    const drafts = [{ request, savedAt: new Date().toISOString() }, ...listRecoveryDrafts(owner).filter(item => item.request.id !== request.id)].slice(0, 20);
    const raw = JSON.stringify(drafts); if (new TextEncoder().encode(raw).length > 2 * 1024 * 1024) return false;
    localStorage.setItem(keyFor(owner), raw); return true;
  } catch { return false; }
}
export function removeRecoveryDraft(owner: string, id: string) { try { localStorage.setItem(keyFor(owner), JSON.stringify(listRecoveryDrafts(owner).filter(item => item.request.id !== id))); } catch { /* Editing must continue if storage is unavailable. */ } }
export function recoveryOwnerFromToken(token: string | null): string | null {
  try { if (!token) return null; const parts = token.split('.'); if (parts.length !== 3) return null;
    const body = parts[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const value: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body.padEnd(Math.ceil(body.length / 4) * 4, '=')), c => c.charCodeAt(0))));
    const id = (value as { userId?: unknown })?.userId; return typeof id === 'string' && id.trim() ? id : null;
  } catch { return null; }
}
