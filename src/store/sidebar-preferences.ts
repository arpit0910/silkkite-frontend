import { SidebarPreferencesSchema, SidebarPreferencesPatchSchema, type SidebarPreferences, type SidebarPreferencesPatch } from '../contracts/sidebar-preferences.js';

const cacheKey = (owner: string | null) => owner ? `silkkite:sidebar:${encodeURIComponent(owner)}` : 'silkkite:sidebar';

export function loadSidebarPreferences(owner: string | null) {
  try {
    const cached = SidebarPreferencesSchema.extend({ pending: SidebarPreferencesPatchSchema.default({}) }).parse(
      JSON.parse(localStorage.getItem(cacheKey(owner)) || '{}'),
    );
    const { pending, ...preferences } = cached;
    return { preferences, pending };
  } catch {
    return { preferences: SidebarPreferencesSchema.parse({}), pending: {} as SidebarPreferencesPatch };
  }
}

export function persistSidebarPreferences(owner: string | null, preferences: SidebarPreferences, pending: SidebarPreferencesPatch) {
  try {
    localStorage.setItem(cacheKey(owner), JSON.stringify({ ...preferences, pending }));
  } catch { /* Keep sidebar controls usable when storage is unavailable. */ }
}

export function hasSidebarChanges(patch: SidebarPreferencesPatch) {
  return ['position', 'theme', 'density', 'responseLayout'].some(key => patch[key as keyof SidebarPreferencesPatch] !== undefined) || Object.values(patch.expandedByWorkspace ?? {}).some(items => Object.keys(items).length > 0);
}

export function acknowledgeSidebarChanges(pending: SidebarPreferencesPatch, sent: SidebarPreferencesPatch): SidebarPreferencesPatch {
  const remaining: SidebarPreferencesPatch = {};
  for (const key of ['position', 'theme', 'density', 'responseLayout'] as const) {
    if (pending[key] !== undefined && pending[key] !== sent[key]) Object.assign(remaining, { [key]: pending[key] });
  }
  for (const [workspaceId, items] of Object.entries(pending.expandedByWorkspace ?? {})) {
    const changes = Object.fromEntries(Object.entries(items).filter(([id, value]) => sent.expandedByWorkspace?.[workspaceId]?.[id] !== value));
    if (Object.keys(changes).length) {
      remaining.expandedByWorkspace ??= {};
      remaining.expandedByWorkspace[workspaceId] = changes;
    }
  }
  return remaining;
}
