import { useEffect, useRef, useState } from 'react';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from './useAppStore.js';
import { hasSidebarChanges } from './sidebar-preferences.js';

export function startSidebarPreferencesSync(owner: string, token: string, onError: (error: boolean) => void) {
  useAppStore.getState().setSidebarPreferencesOwner(owner);
  const controller = new AbortController();
  let active = true;
  let running = false;
  let refreshQueued = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const current = () => active && useAppStore.getState().sessionToken === token && useAppStore.getState().sidebarPreferencesOwnerId === owner;

  const sync = async (refresh = false) => {
    if (!current()) return;
    if (running) { refreshQueued ||= refresh; return; }
    running = true;
    try {
      if (refresh) {
        const preferences = await postpeckerApi.getSidebarPreferences(controller.signal);
        if (!current()) return;
        useAppStore.getState().applySidebarPreferences(owner, preferences);
      }
      while (current()) {
        const patch = useAppStore.getState().sidebarPendingPreferences;
        if (!hasSidebarChanges(patch)) break;
        const preferences = await postpeckerApi.patchSidebarPreferences(patch, controller.signal);
        if (!current()) return;
        useAppStore.getState().applySidebarPreferences(owner, preferences, patch);
      }
      if (current()) onError(false);
    } catch {
      if (current()) onError(true);
    } finally {
      running = false;
      if (current() && refreshQueued) { refreshQueued = false; void sync(true); }
    }
  };
  const refresh = () => { void sync(true); };
  const unsubscribe = useAppStore.subscribe((state, previous) => {
    if (state.sidebarPendingPreferences === previous.sidebarPendingPreferences || !hasSidebarChanges(state.sidebarPendingPreferences)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void sync(); }, 400);
  });
  window.addEventListener('focus', refresh);
  window.addEventListener('online', refresh);
  void sync(true);
  return { refresh, stop: () => {
    active = false;
    controller.abort();
    clearTimeout(timer);
    unsubscribe();
    window.removeEventListener('focus', refresh);
    window.removeEventListener('online', refresh);
  } };
}

export function useSidebarPreferencesSync(owner: string | undefined, token: string | null) {
  const [error, setError] = useState(false);
  const retry = useRef<() => void>(() => {});
  useEffect(() => {
    setError(false);
    if (!owner || !token) return;
    const sync = startSidebarPreferencesSync(owner, token, setError);
    retry.current = sync.refresh;
    return () => { sync.stop(); retry.current = () => {}; };
  }, [owner, token]);
  return { sidebarSyncError: error, retrySidebarSync: () => retry.current() };
}
