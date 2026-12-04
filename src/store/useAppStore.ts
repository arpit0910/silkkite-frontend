import { create } from 'zustand';
import type { RequestDefinition, RunResult, VariableEntry } from '../contracts/index.js';
import { getSessionToken, safeUuid, setSessionToken } from '../api/client.js';

function loadStoredGlobals(): Record<string, VariableEntry[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem('postpecker:globals');
    return raw ? (JSON.parse(raw) as Record<string, VariableEntry[]>) : {};
  } catch {
    return {};
  }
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
    return raw ? (JSON.parse(raw) as CookieItem[]) : [];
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

function loadStoredTabs(): {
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
    const openTabs = Array.isArray(parsed.openTabs) ? parsed.openTabs : [];
    const activeTabId = typeof parsed.activeTabId === 'string' ? parsed.activeTabId : null;
    const openCollectionTabs = Array.isArray(parsed.openCollectionTabs) ? parsed.openCollectionTabs : [];
    const activeCollectionTabId =
      typeof parsed.activeCollectionTabId === 'string' ? parsed.activeCollectionTabId : null;
    return { openTabs, activeTabId, openCollectionTabs, activeCollectionTabId };
  } catch {
    return { openTabs: [], activeTabId: null, openCollectionTabs: [], activeCollectionTabId: null };
  }
}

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
    }
  } catch {
    // ignore storage quota errors
  }
}

export type ThemePreference = 'light' | 'dark' | 'system';

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'dark';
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
    document.documentElement.setAttribute('data-theme', resolved);
  }
}

export interface ConsoleLogEntry {
  id: string;
  timestamp: string;
  requestId: string;
  method: string;
  url: string;
  executionMode: 'backend-runner' | 'browser-direct';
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
  sessionToken: string | null;
  setAuthToken: (token: string | null) => void;
  userRole: string | null;
  setUserRole: (role: string | null) => void;
  activeWorkspaceId: string;
  activeEnvironmentId: string | null;
  executionMode: 'backend-runner' | 'browser-direct';
  sidebarTab: 'collections' | 'environments' | 'history' | 'monitors' | 'mocks';
  sidebarSearch: string;
  openTabs: RequestTab[];
  activeTabId: string | null;
  openCollectionTabs: string[];
  activeCollectionTabId: string | null;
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
  setExecutionMode: (mode: 'backend-runner' | 'browser-direct') => void;
  setSidebarTab: (tab: 'collections' | 'environments' | 'history' | 'monitors' | 'mocks') => void;
  setSidebarSearch: (search: string) => void;
  openRequestTab: (req: RequestDefinition) => void;
  updateActiveDraft: (updater: (prev: RequestDefinition) => RequestDefinition) => void;
  markTabSaved: (req: RequestDefinition) => void;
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
  const initialPref = loadThemePreference();
  const initialResolved = resolveTheme(initialPref);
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
    sessionToken: getSessionToken(),
    setAuthToken: (token) => {
      setSessionToken(token);
      if (!token) {
        persistStoredTabs([], null);
        set({ sessionToken: token, userRole: null, openTabs: [], activeTabId: null });
      } else {
        set({ sessionToken: token });
      }
    },
    userRole: null,
    setUserRole: (userRole) => set({ userRole }),
    activeWorkspaceId: initialWorkspaceId,
    activeEnvironmentId: null,
    executionMode: 'backend-runner',
    sidebarTab: 'collections',
    sidebarSearch: '',
    openTabs: initialTabs.openTabs,
    activeTabId: initialTabs.activeTabId,
    openCollectionTabs: initialTabs.openCollectionTabs,
    activeCollectionTabId: initialTabs.activeCollectionTabId,
    responsesByRequestId: {},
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

    setTheme: (pref) => {
      const resolved = resolveTheme(pref);
      applyThemeToDocument(resolved, pref);
      set({ themePreference: pref, theme: resolved });
    },
    toggleTheme: () =>
      set((s) => {
        const order: ThemePreference[] = ['light', 'dark', 'system'];
        const nextPref = order[(order.indexOf(s.themePreference) + 1) % order.length]!;
        const resolved = resolveTheme(nextPref);
        applyThemeToDocument(resolved, nextPref);
        return { themePreference: nextPref, theme: resolved };
      }),
    setActiveWorkspaceId: (id) =>
      set((state) => {
        persistActiveWorkspaceId(id);
        const keptTabs = state.openTabs.filter((t) => t.draft.workspaceId === id);
        const nextActive = keptTabs.some((t) => t.id === state.activeTabId)
          ? state.activeTabId
          : (keptTabs[0]?.id ?? null);
        persistStoredTabs(keptTabs, nextActive);
        return { activeWorkspaceId: id, openTabs: keptTabs, activeTabId: nextActive };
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
          return { activeTabId: req.id, activeCollectionTabId: null };
        }
        const nextTabs = [
          ...state.openTabs,
          { id: req.id, draft: req, savedVersion: req.version, dirty: false },
        ];
        persistStoredTabs(nextTabs, req.id, state.openCollectionTabs, null);
        return {
          openTabs: nextTabs,
          activeTabId: req.id,
          activeCollectionTabId: null,
        };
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
        return { openTabs: nextTabs };
      }),

    markTabSaved: (req) =>
      set((state) => {
        const nextTabs = state.openTabs.map((tab) =>
          tab.id === req.id ? { ...tab, draft: req, savedVersion: req.version, dirty: false } : tab,
        );
        persistStoredTabs(nextTabs, state.activeTabId);
        return { openTabs: nextTabs };
      }),

    closeTab: (id) =>
      set((state) => {
        const remaining = state.openTabs.filter((t) => t.id !== id);
        const nextActive =
          state.activeTabId === id ? (remaining[remaining.length - 1]?.id ?? null) : state.activeTabId;
        persistStoredTabs(remaining, nextActive);
        return { openTabs: remaining, activeTabId: nextActive };
      }),

    setActiveTabId: (id) =>
      set((state) => {
        persistStoredTabs(state.openTabs, id, state.openCollectionTabs, null);
        return { activeTabId: id, activeCollectionTabId: null };
      }),

    openCollectionTab: (collectionId) =>
      set((state) => {
        const nextCols = state.openCollectionTabs.includes(collectionId)
          ? state.openCollectionTabs
          : [...state.openCollectionTabs, collectionId];
        persistStoredTabs(state.openTabs, null, nextCols, collectionId);
        return { openCollectionTabs: nextCols, activeCollectionTabId: collectionId, activeTabId: null };
      }),

    closeCollectionTab: (collectionId) =>
      set((state) => {
        const nextCols = state.openCollectionTabs.filter((c) => c !== collectionId);
        let nextActiveCol = state.activeCollectionTabId;
        let nextActiveReq = state.activeTabId;
        if (state.activeCollectionTabId === collectionId) {
          nextActiveCol = nextCols[nextCols.length - 1] ?? null;
          if (!nextActiveCol) {
            nextActiveReq = state.openTabs[state.openTabs.length - 1]?.id ?? null;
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
        const nextActiveReq = collectionId ? null : (state.openTabs[state.openTabs.length - 1]?.id ?? null);
        persistStoredTabs(state.openTabs, nextActiveReq, state.openCollectionTabs, collectionId);
        return { activeCollectionTabId: collectionId, activeTabId: nextActiveReq };
      }),

  closeAllTabs: () =>
    set(() => {
      persistStoredTabs([], null, [], null);
      return { openTabs: [], activeTabId: null, openCollectionTabs: [], activeCollectionTabId: null };
    }),

  closeOtherTabs: (target) =>
    set((state) => {
      if (target.kind === 'collection') {
        const nextCols = state.openCollectionTabs.filter((c) => c === target.id);
        persistStoredTabs([], null, nextCols, target.id);
        return {
          openTabs: [],
          activeTabId: null,
          openCollectionTabs: nextCols,
          activeCollectionTabId: target.id,
        };
      }
      const nextReqs = state.openTabs.filter((t) => t.id === target.id);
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
