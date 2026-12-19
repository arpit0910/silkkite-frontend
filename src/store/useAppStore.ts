import { loadSidebarPreferences, persistSidebarPreferences, acknowledgeSidebarChanges } from './sidebar-preferences.js';
import { mergeSidebarPreferences, type SidebarPreferences, type SidebarPreferencesPatch } from '../contracts/sidebar-preferences.js';
import { recoveryOwnerFromToken, saveRecoveryDraft, removeRecoveryDraft } from '../api/draft-recovery.js';
import { create } from 'zustand';
import { z } from 'zod';
import { KeyValueEntrySchema, RequestDefinitionSchema } from '../contracts/index.js';
import type { RequestDefinition, RunResult, VariableEntry } from '../contracts/index.js';
import { queryClient } from '../api/queryClient.js';
import { getSessionToken, safeUuid, setSessionToken } from '../api/client.js';

function loadStoredGlobals(): Record<string, VariableEntry[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem('postpecker:globals');
    const parsed = z.record(z.string(), z.array(KeyValueEntrySchema.extend({ isSecret: z.boolean(), secretRef: z.string().optional(), localOverride: z.string().optional() }))).safeParse(raw ? JSON.parse(raw) : {});
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

const initialSidebarOwner = recoveryOwnerFromToken(getSessionToken());
const initialSidebarPreferences = loadSidebarPreferences(initialSidebarOwner);

function cacheSidebarState(state: Pick<AppState, 'sidebarPreferencesOwnerId' | 'sidebarPosition' | 'sidebarExpandedByWorkspace' | 'sidebarPendingPreferences' | 'themePreference' | 'density' | 'responseLayout'>) {
  persistSidebarPreferences(state.sidebarPreferencesOwnerId, {
    position: state.sidebarPosition,
    theme: state.themePreference,
    density: state.density,
    responseLayout: state.responseLayout,
    expandedByWorkspace: state.sidebarExpandedByWorkspace,
  }, state.sidebarPendingPreferences);
}

export interface CookieItem {
  id: string;
  domain: string;
  name: string;
  value: string;
  path: string;
}

function loadStoredCookies(): CookieItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem('postpecker:cookies');
    const parsed = z.array(z.object({ id: z.string(), domain: z.string(), name: z.string(), value: z.string(), path: z.string() })).safeParse(raw ? JSON.parse(raw) : []);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export interface RequestTab {
  id: string;
  draft: RequestDefinition;
  savedVersion: number;
  dirty: boolean;
}

export interface ConflictState {
  localDraft: RequestDefinition;
  serverState: RequestDefinition;
  serverRevision: number;
}

function loadStoredActiveWorkspaceId(): string {
  try {
    if (typeof localStorage === 'undefined') return 'ws-default';
    return localStorage.getItem('silkkite:activeWorkspaceId') || 'ws-default';
  } catch {
    return 'ws-default';
  }
}

function persistActiveWorkspaceId(id: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('silkkite:activeWorkspaceId', id);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadStoredTabs(): {
  openTabs: RequestTab[];
  activeTabId: string | null;
  openCollectionTabs: string[];
  activeCollectionTabId: string | null;
} {
  try {
    if (typeof localStorage === 'undefined') {
      return { openTabs: [], activeTabId: null, openCollectionTabs: [], activeCollectionTabId: null };
    }
    const raw = localStorage.getItem('silkkite:tabs');
    if (!raw) return { openTabs: [], activeTabId: null, openCollectionTabs: [], activeCollectionTabId: null };
    const parsed = JSON.parse(raw) as {
      openTabs?: RequestTab[];
      activeTabId?: string | null;
      openCollectionTabs?: string[];
      activeCollectionTabId?: string | null;
    };
    const openTabs = Array.isArray(parsed.openTabs) ? parsed.openTabs.flatMap((tab) => {
      const draft = RequestDefinitionSchema.safeParse(tab?.draft);
      if (!draft.success || tab.id !== draft.data.id) return [];
      return [{ id: tab.id, draft: draft.data, savedVersion: Number.isInteger(tab.savedVersion) && tab.savedVersion > 0 ? tab.savedVersion : draft.data.version, dirty: tab.dirty === true }];
    }) : [];
    const activeTabId = openTabs.some((tab) => tab.id === parsed.activeTabId) ? parsed.activeTabId! : null;
    const openCollectionTabs = Array.isArray(parsed.openCollectionTabs) ? parsed.openCollectionTabs.filter((id) => typeof id === 'string') : [];
    const activeCollectionTabId =
      openCollectionTabs.includes(parsed.activeCollectionTabId ?? '') ? parsed.activeCollectionTabId! : null;
    return { openTabs, activeTabId, openCollectionTabs, activeCollectionTabId };
  } catch {
    return { openTabs: [], activeTabId: null, openCollectionTabs: [], activeCollectionTabId: null };
  }
}

let lastDraftPersistence = false;
function persistStoredTabs(
  openTabs: RequestTab[],
  activeTabId: string | null,
  openCollectionTabs: string[] = useAppStore.getState().openCollectionTabs,
  activeCollectionTabId: string | null = useAppStore.getState().activeCollectionTabId,
): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        'silkkite:tabs',
        JSON.stringify({ openTabs, activeTabId, openCollectionTabs, activeCollectionTabId }),
      );
      lastDraftPersistence = true;
      const owner = recoveryOwnerFromToken(getSessionToken());
      if (owner) for (const tab of openTabs) if (tab.dirty && !saveRecoveryDraft(owner, tab.draft)) lastDraftPersistence = false;
      return;
    }
  } catch { /* Report storage failures to the editor instead of claiming recovery is available. */ }
  lastDraftPersistence = false;
}

export type ThemePreference = 'light' | 'dark' | 'system';

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function loadThemePreference(): ThemePreference {
  try {
    if (typeof localStorage === 'undefined') return 'system';
    const raw = localStorage.getItem('silkkite:theme');
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function applyThemeToDocument(resolved: 'light' | 'dark', pref: ThemePreference): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('silkkite:theme', pref);
    }
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme-changing', '');
    root.setAttribute('data-theme', resolved);
    // Commit the new colors together, without interpolating through low-contrast combinations.
    void root.offsetHeight;
    root.removeAttribute('data-theme-changing');
  }
}

export interface ConsoleLogEntry {
  id: string;
  timestamp: string;
  requestId: string;
  method: string;
  url: string;
  executionMode: 'backend-runner' | 'browser-direct' | 'local-agent';
  status: 'completed' | 'failed' | 'cancelled';
  statusCode: number | null;
  totalMs: number;
  byteCount: number;
  requestHeaders: Array<{ key: string; value: string }>;
  responseHeaders: Array<{ name: string; value: string }>;
  consoleOutput: string[];
  errorMessage?: string | null;
}

interface AppState {
  theme: 'light' | 'dark';
  themePreference: ThemePreference;
  density: SidebarPreferences['density'];
  responseLayout: SidebarPreferences['responseLayout'];
  setDensity: (density: SidebarPreferences['density']) => void;
  setResponseLayout: (layout: SidebarPreferences['responseLayout']) => void;
  sessionToken: string | null;
  setAuthToken: (token: string | null) => void;
  userRole: string | null;
  setUserRole: (role: string | null) => void;
  activeWorkspaceId: string;
  activeEnvironmentId: string | null;
  executionMode: 'backend-runner' | 'browser-direct' | 'local-agent';
  sidebarTab: 'overview' | 'collections' | 'environments' | 'history' | 'monitors' | 'mocks' | 'tools' | 'emails';
  sidebarSearch: string;
  sidebarPreferencesOwnerId: string | null;
  sidebarPendingPreferences: SidebarPreferencesPatch;
  setSidebarPreferencesOwner: (owner: string | null) => void;
  applySidebarPreferences: (owner: string, preferences: SidebarPreferences, sent?: SidebarPreferencesPatch) => void;
  sidebarPosition: 'left' | 'right';
  sidebarExpandedByWorkspace: Record<string, Record<string, boolean>>;
  setSidebarPosition: (position: 'left' | 'right') => void;
  setSidebarExpanded: (workspaceId: string, updater: (expanded: Record<string, boolean>) => Record<string, boolean>) => void;
  openTabs: RequestTab[];
  activeTabId: string | null;
  openCollectionTabs: string[];
  activeCollectionTabId: string | null;
  successfulBaselinesByRequestId: Record<string, { statusCode: number; totalMs: number; byteCount: number; executionMode: RunResult['executionMode'] }>;
  responsesByRequestId: Record<string, RunResult>;
  isSendingByRequestId: Record<string, boolean>;
  importModalOpen: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'dev';
  profileModalOpen: boolean;
  adminModalOpen: boolean;
  runnerCollectionId: string | null;
  activeConflict: ConflictState | null;

  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
  setActiveWorkspaceId: (id: string) => void;
  setActiveEnvironmentId: (id: string | null) => void;
  setExecutionMode: (mode: 'backend-runner' | 'browser-direct' | 'local-agent') => void;
  setSidebarTab: (tab: 'overview' | 'collections' | 'environments' | 'history' | 'monitors' | 'mocks' | 'tools' | 'emails') => void;
  setSidebarSearch: (search: string) => void;
  openRequestTab: (req: RequestDefinition) => void;
  draftPersisted: boolean;
  restoreDraft: (request: RequestDefinition) => void;
  updateActiveDraft: (updater: (prev: RequestDefinition) => RequestDefinition) => void;
  syncRequestMetadata: (request: RequestDefinition) => void;
  markTabSaved: (req: RequestDefinition, submittedDraft?: RequestDefinition) => void;
  closeTab: (id: string) => void;
  setActiveTabId: (id: string | null) => void;
  openCollectionTab: (collectionId: string) => void;
  closeCollectionTab: (collectionId: string) => void;
  setActiveCollectionTabId: (collectionId: string | null) => void;
  closeAllTabs: () => void;
  closeOtherTabs: (target: { kind: 'request' | 'collection'; id: string }) => void;
  setResponse: (requestId: string, result: RunResult) => void;
  setSending: (requestId: string, sending: boolean) => void;
  setImportModalOpen: (open: boolean) => void;
  setAuthModalOpen: (open: boolean, mode?: 'login' | 'register' | 'dev') => void;
  setProfileModalOpen: (open: boolean) => void;
  setAdminModalOpen: (open: boolean) => void;
  setRunnerCollectionId: (id: string | null) => void;
  editingCollectionId: string | null;
  setEditingCollectionId: (id: string | null) => void;
  editingFolderId: string | null;
  setEditingFolderId: (id: string | null) => void;
  presenceMembers: Array<{ socketId: string; userId: string; email: string; displayName: string; requestId: string | null }>;
  setPresenceMembers: (members: Array<{ socketId: string; userId: string; email: string; displayName: string; requestId: string | null }>) => void;
  globalVariablesByWorkspace: Record<string, VariableEntry[]>;
  setGlobalVariables: (workspaceId: string, vars: VariableEntry[]) => void;
  globalModalOpen: boolean;
  setGlobalModalOpen: (open: boolean) => void;
  cookies: CookieItem[];
  setCookies: (cookies: CookieItem[]) => void;
  mergeResponseCookies: (domain: string, incoming: Array<{ name: string; value: string; path?: string }>) => void;
  cookieModalOpen: boolean;
  setCookieModalOpen: (open: boolean) => void;
  workspaceModalOpen: boolean;
  setWorkspaceModalOpen: (open: boolean) => void;
  infoPage: 'help' | 'faq' | 'features' | null;
  setInfoPage: (page: 'help' | 'faq' | 'features' | null) => void;
  setActiveConflict: (conflict: ConflictState | null) => void;
  consoleOpen: boolean;
  setConsoleOpen: (open: boolean) => void;
  consoleEntries: ConsoleLogEntry[];
  pushConsoleEntry: (entry: ConsoleLogEntry) => void;
  clearConsoleEntries: () => void;
  sessionRevokedMessage: string | null;
  setSessionRevokedMessage: (msg: string | null) => void;
}

export const useAppStore = create<AppState>((set) => {
  const initialPref = initialSidebarOwner ? initialSidebarPreferences.preferences.theme : loadThemePreference();
  const initialResolved = resolveTheme(initialPref);
  applyThemeToDocument(initialResolved, initialPref);
  const initialTabs = loadStoredTabs();
  const initialWorkspaceId = loadStoredActiveWorkspaceId();
  if (typeof window !== 'undefined' && window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', () => {
      const current = useAppStore.getState();
      if (current.themePreference === 'system') {
        const nextResolved = resolveTheme('system');
        applyThemeToDocument(nextResolved, 'system');
        useAppStore.setState({ theme: nextResolved });
      }
    });
  }

  return {
    theme: initialResolved,
    themePreference: initialPref,
    density: initialSidebarPreferences.preferences.density,
    responseLayout: initialSidebarPreferences.preferences.responseLayout,
    sessionToken: getSessionToken(),
    setAuthToken: (token) => {
      const changed = token !== getSessionToken() || token === null;
      setSessionToken(token);
      if (!changed) {
        if (token) set({ sessionRevokedMessage: null });
        return;
      }
      queryClient.clear();
      try {
        if (typeof localStorage !== 'undefined') {
          for (const key of Object.keys(localStorage)) {
            if (key.startsWith('postpecker:cache:') || ['postpecker:globals', 'postpecker:cookies', 'silkkite:tabs'].includes(key)) localStorage.removeItem(key);
          }
        }
      } catch { /* Private browsing may disable storage. */ }
      persistStoredTabs([], null, [], null);
      const owner = recoveryOwnerFromToken(token);
      const cachedSidebar = loadSidebarPreferences(owner);
      applyThemeToDocument(resolveTheme(cachedSidebar.preferences.theme), cachedSidebar.preferences.theme);
      set({ themePreference: cachedSidebar.preferences.theme, theme: resolveTheme(cachedSidebar.preferences.theme), density: cachedSidebar.preferences.density, responseLayout: cachedSidebar.preferences.responseLayout, sidebarPreferencesOwnerId: owner, sidebarPosition: cachedSidebar.preferences.position,
        sidebarExpandedByWorkspace: cachedSidebar.preferences.expandedByWorkspace, sidebarPendingPreferences: cachedSidebar.pending,
        sessionToken: token, ...(token ? { sessionRevokedMessage: null } : {}), userRole: null, openTabs: [], activeTabId: null,
        openCollectionTabs: [], activeCollectionTabId: null, activeEnvironmentId: null,
        successfulBaselinesByRequestId: {}, responsesByRequestId: {}, isSendingByRequestId: {}, consoleEntries: [],
        globalVariablesByWorkspace: {}, cookies: [], presenceMembers: [], activeConflict: null,
        sidebarTab: 'overview', sidebarSearch: '',
      });
    },
    userRole: null,
    setUserRole: (userRole) => set({ userRole }),
    activeWorkspaceId: initialWorkspaceId,
    activeEnvironmentId: null,
    executionMode: 'backend-runner',
    sidebarTab: 'overview',
    sidebarSearch: '',
    sidebarPreferencesOwnerId: initialSidebarOwner,
    sidebarPendingPreferences: initialSidebarPreferences.pending,
    sidebarPosition: initialSidebarPreferences.preferences.position,
    sidebarExpandedByWorkspace: initialSidebarPreferences.preferences.expandedByWorkspace,
    setSidebarPreferencesOwner: (owner) => set((state) => {
      if (owner === state.sidebarPreferencesOwnerId) return state;
      const cached = loadSidebarPreferences(owner);
      applyThemeToDocument(resolveTheme(cached.preferences.theme), cached.preferences.theme);
      return { themePreference: cached.preferences.theme, theme: resolveTheme(cached.preferences.theme), density: cached.preferences.density, responseLayout: cached.preferences.responseLayout, sidebarPreferencesOwnerId: owner, sidebarPosition: cached.preferences.position,
        sidebarExpandedByWorkspace: cached.preferences.expandedByWorkspace, sidebarPendingPreferences: cached.pending };
    }),
    applySidebarPreferences: (owner, preferences, sent) => set((state) => {
      if (owner !== state.sidebarPreferencesOwnerId) return state;
      const sidebarPendingPreferences = sent ? acknowledgeSidebarChanges(state.sidebarPendingPreferences, sent) : state.sidebarPendingPreferences;
      const merged = mergeSidebarPreferences(preferences, sidebarPendingPreferences);
      applyThemeToDocument(resolveTheme(merged.theme), merged.theme);
      const next = { themePreference: merged.theme, theme: resolveTheme(merged.theme), density: merged.density, responseLayout: merged.responseLayout, sidebarPosition: merged.position, sidebarExpandedByWorkspace: merged.expandedByWorkspace, sidebarPendingPreferences };
      cacheSidebarState({ ...state, ...next });
      return next;
    }),
    setSidebarPosition: (sidebarPosition) => set((state) => {
      const sidebarPendingPreferences = { ...state.sidebarPendingPreferences, position: sidebarPosition };
      cacheSidebarState({ ...state, sidebarPosition, sidebarPendingPreferences });
      return { sidebarPosition, sidebarPendingPreferences };
    }),
    setSidebarExpanded: (workspaceId, updater) => set((state) => {
      const current = state.sidebarExpandedByWorkspace[workspaceId] ?? {};
      const updated = updater(current);
      const changed = Object.fromEntries(Object.entries(updated).filter(([id, value]) => current[id] !== value));
      if (!Object.keys(changed).length) return state;
      const sidebarExpandedByWorkspace = { ...state.sidebarExpandedByWorkspace, [workspaceId]: updated };
      const sidebarPendingPreferences = {
        ...state.sidebarPendingPreferences,
        expandedByWorkspace: {
          ...state.sidebarPendingPreferences.expandedByWorkspace,
          [workspaceId]: { ...state.sidebarPendingPreferences.expandedByWorkspace?.[workspaceId], ...changed },
        },
      };
      cacheSidebarState({ ...state, sidebarExpandedByWorkspace, sidebarPendingPreferences });
      return { sidebarExpandedByWorkspace, sidebarPendingPreferences };
    }),
    openTabs: initialTabs.openTabs,
    activeTabId: initialTabs.activeTabId,
    openCollectionTabs: initialTabs.openCollectionTabs,
    activeCollectionTabId: initialTabs.activeCollectionTabId,
    successfulBaselinesByRequestId: {}, responsesByRequestId: {},
    isSendingByRequestId: {},
    importModalOpen: false,
    authModalOpen: false,
    authModalMode: 'login',
    profileModalOpen: false,
    adminModalOpen: false,
    runnerCollectionId: null,
    editingCollectionId: null,
    editingFolderId: null,
    presenceMembers: [],
    setPresenceMembers: (presenceMembers) => set({ presenceMembers }),
    globalVariablesByWorkspace: loadStoredGlobals(),
    globalModalOpen: false,
    cookies: loadStoredCookies(),
    cookieModalOpen: false,
    workspaceModalOpen: false,
    activeConflict: null,

    setTheme: (pref) => set((state) => {
      const theme = resolveTheme(pref);
      applyThemeToDocument(theme, pref);
      const next = { themePreference: pref, theme, sidebarPendingPreferences: { ...state.sidebarPendingPreferences, theme: pref } };
      cacheSidebarState({ ...state, ...next });
      return next;
    }),
    toggleTheme: () => {
      const state = useAppStore.getState();
      const order: ThemePreference[] = ['light', 'dark', 'system'];
      state.setTheme(order[(order.indexOf(state.themePreference) + 1) % order.length]!);
    },
    setDensity: (density) => set((state) => {
      const next = { density, sidebarPendingPreferences: { ...state.sidebarPendingPreferences, density } };
      cacheSidebarState({ ...state, ...next });
      return next;
    }),
    setResponseLayout: (responseLayout) => set((state) => {
      const next = { responseLayout, sidebarPendingPreferences: { ...state.sidebarPendingPreferences, responseLayout } };
      cacheSidebarState({ ...state, ...next });
      return next;
    }),
    setActiveWorkspaceId: (id) =>
      set((state) => {
        if (id === state.activeWorkspaceId) return state;
        persistActiveWorkspaceId(id);
        const keptTabs = state.openTabs.filter((t) => t.draft.workspaceId === id);
        const nextActive = keptTabs.some((t) => t.id === state.activeTabId)
          ? state.activeTabId
          : (keptTabs[0]?.id ?? null);
        persistStoredTabs(state.openTabs, nextActive, [], null);
        return { activeWorkspaceId: id, activeTabId: nextActive, activeEnvironmentId: null, openCollectionTabs: [], activeCollectionTabId: null };
      }),
    setActiveEnvironmentId: (id) => set({ activeEnvironmentId: id }),
    setExecutionMode: (mode) => set({ executionMode: mode }),
    setSidebarTab: (tab) => set({ sidebarTab: tab }),
    setSidebarSearch: (sidebarSearch) => set({ sidebarSearch }),

    openRequestTab: (req) =>
      set((state) => {
        const existing = state.openTabs.find((t) => t.id === req.id);
        if (existing) {
          persistStoredTabs(state.openTabs, req.id, state.openCollectionTabs, null);
          return { activeTabId: req.id, activeCollectionTabId: null, sidebarTab: ['overview', 'tools', 'monitors', 'emails'].includes(state.sidebarTab) ? 'collections' : state.sidebarTab };
        }
        const nextTabs = [
          ...state.openTabs,
          { id: req.id, draft: req, savedVersion: req.version, dirty: false },
        ];
        persistStoredTabs(nextTabs, req.id, state.openCollectionTabs, null);
        return {
          openTabs: nextTabs,
          sidebarTab: ['overview', 'tools', 'monitors', 'emails'].includes(state.sidebarTab) ? 'collections' : state.sidebarTab,
          activeTabId: req.id,
          activeCollectionTabId: null,
        };
      }),

    draftPersisted: true,
    restoreDraft: (request) => set((state) => {
      const tab = { id: request.id, draft: request, savedVersion: request.version, dirty: true };
      const openTabs = [...state.openTabs.filter(item => item.id !== request.id), tab];
      persistStoredTabs(openTabs, request.id);
      return { openTabs, activeTabId: request.id, activeCollectionTabId: null, sidebarTab: 'collections', draftPersisted: lastDraftPersistence };
    }),
    updateActiveDraft: (updater) =>
      set((state) => {
        if (!state.activeTabId) return state;
        const nextTabs = state.openTabs.map((tab) =>
          tab.id === state.activeTabId
            ? { ...tab, draft: updater(tab.draft), dirty: true }
            : tab,
        );
        persistStoredTabs(nextTabs, state.activeTabId);
        return { openTabs: nextTabs, draftPersisted: lastDraftPersistence };
      }),

    syncRequestMetadata: (request) => set(state => {
      const openTabs = state.openTabs.map(tab => tab.id !== request.id ? tab : tab.dirty
        ? { ...tab, draft: { ...tab.draft, collectionId: request.collectionId, folderId: request.folderId, name: request.name, sortOrder: request.sortOrder, version: request.version }, savedVersion: request.version }
        : { ...tab, draft: request, savedVersion: request.version });
      persistStoredTabs(openTabs, state.activeTabId);
      return { openTabs, draftPersisted: lastDraftPersistence };
    }),
    markTabSaved: (req, submittedDraft) =>
      set((state) => {
        const nextTabs = state.openTabs.map((tab) =>
          tab.id !== req.id ? tab : submittedDraft && tab.draft !== submittedDraft
            ? { ...tab, draft: { ...tab.draft, version: req.version }, savedVersion: req.version, dirty: true }
            : { ...tab, draft: req, savedVersion: req.version, dirty: false },
        );
        persistStoredTabs(nextTabs, state.activeTabId);
        const owner = recoveryOwnerFromToken(getSessionToken());
        if (owner && !nextTabs.find(tab => tab.id === req.id)?.dirty) removeRecoveryDraft(owner, req.id);
        return { openTabs: nextTabs, draftPersisted: lastDraftPersistence };
      }),

    closeTab: (id) =>
      set((state) => {
        const remaining = state.openTabs.filter((t) => t.id !== id);
        const nextActive =
          state.activeTabId === id ? (remaining.filter((tab) => tab.draft.workspaceId === state.activeWorkspaceId).at(-1)?.id ?? null) : state.activeTabId;
        persistStoredTabs(remaining, nextActive);
        return { openTabs: remaining, activeTabId: nextActive };
      }),

    setActiveTabId: (id) =>
      set((state) => {
        persistStoredTabs(state.openTabs, id, state.openCollectionTabs, null);
        return { activeTabId: id, activeCollectionTabId: null, sidebarTab: ['overview', 'tools', 'monitors', 'emails'].includes(state.sidebarTab) ? 'collections' : state.sidebarTab };
      }),

    openCollectionTab: (collectionId) =>
      set((state) => {
        const nextCols = state.openCollectionTabs.includes(collectionId)
          ? state.openCollectionTabs
          : [...state.openCollectionTabs, collectionId];
        persistStoredTabs(state.openTabs, null, nextCols, collectionId);
        return { openCollectionTabs: nextCols, activeCollectionTabId: collectionId, activeTabId: null, sidebarTab: ['overview', 'tools', 'monitors', 'emails'].includes(state.sidebarTab) ? 'collections' : state.sidebarTab };
      }),

    closeCollectionTab: (collectionId) =>
      set((state) => {
        const nextCols = state.openCollectionTabs.filter((c) => c !== collectionId);
        let nextActiveCol = state.activeCollectionTabId;
        let nextActiveReq = state.activeTabId;
        if (state.activeCollectionTabId === collectionId) {
          nextActiveCol = nextCols[nextCols.length - 1] ?? null;
          if (!nextActiveCol) {
            nextActiveReq = state.openTabs.filter((tab) => tab.draft.workspaceId === state.activeWorkspaceId).at(-1)?.id ?? null;
          }
        }
        persistStoredTabs(state.openTabs, nextActiveReq, nextCols, nextActiveCol);
        return {
          openCollectionTabs: nextCols,
          activeCollectionTabId: nextActiveCol,
          activeTabId: nextActiveReq,
        };
      }),

    setActiveCollectionTabId: (collectionId) =>
      set((state) => {
        const nextActiveReq = collectionId ? null : (state.openTabs.filter((tab) => tab.draft.workspaceId === state.activeWorkspaceId).at(-1)?.id ?? null);
        persistStoredTabs(state.openTabs, nextActiveReq, state.openCollectionTabs, collectionId);
        return { activeCollectionTabId: collectionId, activeTabId: nextActiveReq };
      }),

  closeAllTabs: () =>
    set((state) => {
      const kept = state.openTabs.filter((tab) => tab.draft.workspaceId !== state.activeWorkspaceId);
      persistStoredTabs(kept, null, [], null);
      return { openTabs: kept, activeTabId: null, openCollectionTabs: [], activeCollectionTabId: null };
    }),

  closeOtherTabs: (target) =>
    set((state) => {
      if (target.kind === 'collection') {
        const nextCols = state.openCollectionTabs.filter((c) => c === target.id);
        const kept = state.openTabs.filter((tab) => tab.draft.workspaceId !== state.activeWorkspaceId);
        persistStoredTabs(kept, null, nextCols, target.id);
        return {
          openTabs: kept,
          activeTabId: null,
          openCollectionTabs: nextCols,
          activeCollectionTabId: target.id,
        };
      }
      const nextReqs = state.openTabs.filter((t) => t.id === target.id || t.draft.workspaceId !== state.activeWorkspaceId);
      persistStoredTabs(nextReqs, target.id, [], null);
      return {
        openTabs: nextReqs,
        activeTabId: target.id,
        openCollectionTabs: [],
        activeCollectionTabId: null,
      };
    }),

    setResponse: (requestId, result) =>
      set((state) => ({
        responsesByRequestId: { ...state.responsesByRequestId, [requestId]: result },
        successfulBaselinesByRequestId: result.status === 'completed' && result.statusCode !== null && result.statusCode >= 200 && result.statusCode < 300 && result.assertions.every(assertion => assertion.passed)
          ? Object.fromEntries([...Object.entries(state.successfulBaselinesByRequestId).filter(([id]) => id !== requestId).slice(-99), [requestId, { statusCode: result.statusCode, totalMs: Math.max(0, Math.min(86400000, result.timings.totalMs)), byteCount: Math.max(0, Math.min(1000000000, result.byteCount)), executionMode: result.executionMode }]]) : state.successfulBaselinesByRequestId,
      })),

    setSending: (requestId, sending) =>
      set((state) => ({
        isSendingByRequestId: { ...state.isSendingByRequestId, [requestId]: sending },
      })),

    setImportModalOpen: (open) => set({ importModalOpen: open }),
    setAuthModalOpen: (open, mode) =>
      set((s) => ({ authModalOpen: open, authModalMode: mode ?? s.authModalMode })),
    setProfileModalOpen: (profileModalOpen) => set({ profileModalOpen }),
    setAdminModalOpen: (open) => set({ adminModalOpen: open }),
    setRunnerCollectionId: (runnerCollectionId) => set({ runnerCollectionId }),
    setEditingCollectionId: (editingCollectionId) => set({ editingCollectionId }),
    setEditingFolderId: (editingFolderId) => set({ editingFolderId }),
    setGlobalVariables: (workspaceId, vars) =>
      set((state) => {
        const next = { ...state.globalVariablesByWorkspace, [workspaceId]: vars };
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('postpecker:globals', JSON.stringify(next));
          }
        } catch {
          // ignore storage quota errors
        }
        return { globalVariablesByWorkspace: next };
      }),
    setGlobalModalOpen: (globalModalOpen) => set({ globalModalOpen }),
    setCookies: (cookies) => {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('postpecker:cookies', JSON.stringify(cookies));
        }
      } catch {
        // ignore storage quota errors
      }
      set({ cookies });
    },
    mergeResponseCookies: (domain, incoming) =>
      set((state) => {
        if (!incoming.length) return state;
        const next = [...state.cookies];
        for (const c of incoming) {
          if (!c.name) continue;
          const idx = next.findIndex((item) => item.domain === domain && item.name === c.name);
          if (idx >= 0) {
            next[idx] = { ...next[idx]!, value: c.value, path: c.path ?? next[idx]!.path };
          } else {
            next.push({
              id: safeUuid(),
              domain,
              name: c.name,
              value: c.value,
              path: c.path ?? '/',
            });
          }
        }
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('postpecker:cookies', JSON.stringify(next));
          }
        } catch {
          // ignore storage quota errors
        }
        return { cookies: next };
      }),
    setCookieModalOpen: (cookieModalOpen) => set({ cookieModalOpen }),
    setWorkspaceModalOpen: (workspaceModalOpen) => set({ workspaceModalOpen }),
    infoPage: null,
    setInfoPage: (infoPage) => set({ infoPage }),
    setActiveConflict: (activeConflict) => set({ activeConflict }),
    consoleOpen: false,
    setConsoleOpen: (consoleOpen) => set({ consoleOpen }),
    consoleEntries: [],
    pushConsoleEntry: (entry) =>
      set((state) => ({
        consoleEntries: [entry, ...state.consoleEntries].slice(0, 200),
      })),
    clearConsoleEntries: () => set({ consoleEntries: [] }),
    sessionRevokedMessage: null,
    setSessionRevokedMessage: (sessionRevokedMessage) => set({ sessionRevokedMessage }),
  };
});
