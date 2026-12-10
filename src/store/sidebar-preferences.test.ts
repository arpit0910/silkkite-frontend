import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { postpeckerApi } from '../api/client.js';
import { mergeSidebarPreferences, type SidebarPreferences, type SidebarPreferencesPatch } from '../contracts/sidebar-preferences.js';
import { loadSidebarPreferences } from './sidebar-preferences.js';
import { useAppStore } from './useAppStore.js';
import { startSidebarPreferencesSync } from './useSidebarPreferencesSync.js';

const defaults: SidebarPreferences = { theme: 'system', density: 'compact', responseLayout: 'split', position: 'left', expandedByWorkspace: {} };
const original = useAppStore.getState();
let stop: (() => void) | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } });
  vi.stubGlobal('window', new EventTarget());
  useAppStore.setState({ ...original, sessionToken: 'alice-session', sidebarPreferencesOwnerId: null, sidebarPendingPreferences: {}, sidebarPosition: 'left', sidebarExpandedByWorkspace: {} });
});
afterEach(() => { stop?.(); stop = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); useAppStore.setState(original); });
const settle = () => vi.advanceTimersByTimeAsync(0);

it('scopes cached choices and unsent edits to their account', () => {
  useAppStore.getState().setSidebarPreferencesOwner('alice');
  useAppStore.getState().setSidebarPosition('right');
  useAppStore.getState().setSidebarExpanded('ws', () => ({ col: false }));
  useAppStore.getState().setSidebarPreferencesOwner('bob');
  expect(useAppStore.getState().sidebarPosition).toBe('left');
  expect(useAppStore.getState().sidebarExpandedByWorkspace).toEqual({});
  expect(useAppStore.getState().sidebarPendingPreferences).toEqual({});
  expect(loadSidebarPreferences('alice')).toEqual({ preferences: { ...defaults, position: 'right', expandedByWorkspace: { ws: { col: false } } }, pending: { position: 'right', expandedByWorkspace: { ws: { col: false } } } });
});

it('loads account settings and debounces only changed items into one patch', async () => {
  let remote: SidebarPreferences = { ...defaults, position: 'right', expandedByWorkspace: { ws: { col: true } } };
  const get = vi.spyOn(postpeckerApi, 'getSidebarPreferences').mockImplementation(async () => remote);
  const patch = vi.spyOn(postpeckerApi, 'patchSidebarPreferences').mockImplementation(async changes => { remote = mergeSidebarPreferences(remote, changes); return remote; });
  stop = startSidebarPreferencesSync('alice', 'alice-session', vi.fn()).stop;
  await settle();
  expect(useAppStore.getState().sidebarPosition).toBe('right');
  useAppStore.getState().setSidebarPosition('left');
  useAppStore.getState().setSidebarExpanded('ws', current => ({ ...current, folder: false }));
  await vi.advanceTimersByTimeAsync(399); expect(patch).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(patch).toHaveBeenCalledTimes(1);
  expect(patch.mock.calls[0]?.[0]).toEqual({ position: 'left', expandedByWorkspace: { ws: { folder: false } } });
  expect(useAppStore.getState().sidebarPendingPreferences).toEqual({});
  remote = { ...defaults, position: 'right', expandedByWorkspace: { ws: { col: false, folder: false } } };
  window.dispatchEvent(new Event('focus')); await settle();
  expect(get).toHaveBeenCalledTimes(2);
  expect(useAppStore.getState().sidebarPosition).toBe('right');
  expect(useAppStore.getState().sidebarExpandedByWorkspace.ws?.col).toBe(false);
});

it('preserves clicks made during loading and while a previous save is in flight', async () => {
  let load!: (preferences: SidebarPreferences) => void;
  let save!: (preferences: SidebarPreferences) => void;
  vi.spyOn(postpeckerApi, 'getSidebarPreferences').mockReturnValue(new Promise(resolve => { load = resolve; }));
  const patch = vi.spyOn(postpeckerApi, 'patchSidebarPreferences').mockImplementationOnce(() => new Promise(resolve => { save = resolve; })).mockImplementation(async changes => mergeSidebarPreferences(defaults, changes));
  stop = startSidebarPreferencesSync('alice', 'alice-session', vi.fn()).stop;
  useAppStore.getState().setSidebarExpanded('ws', () => ({ col: false }));
  load({ ...defaults, position: 'right', expandedByWorkspace: { ws: { col: true } } }); await settle();
  expect(useAppStore.getState().sidebarExpandedByWorkspace.ws?.col).toBe(false);
  useAppStore.getState().setSidebarExpanded('ws', () => ({ col: true }));
  save({ ...defaults, position: 'right', expandedByWorkspace: { ws: { col: false } } }); await settle();
  expect(patch).toHaveBeenCalledTimes(2);
  expect(patch.mock.calls[1]?.[0]).toEqual({ expandedByWorkspace: { ws: { col: true } } });
  expect(useAppStore.getState().sidebarExpandedByWorkspace.ws?.col).toBe(true);
  expect(useAppStore.getState().sidebarPendingPreferences).toEqual({});
});

it('retains failed changes for reload and retries them after reconnecting', async () => {
  vi.spyOn(postpeckerApi, 'getSidebarPreferences').mockResolvedValue(defaults);
  const patch = vi.spyOn(postpeckerApi, 'patchSidebarPreferences').mockRejectedValueOnce(new Error('Offline')).mockImplementation(async (changes: SidebarPreferencesPatch) => mergeSidebarPreferences(defaults, changes));
  const onError = vi.fn();
  stop = startSidebarPreferencesSync('alice', 'alice-session', onError).stop; await settle();
  useAppStore.getState().setSidebarPosition('right'); await vi.advanceTimersByTimeAsync(400);
  expect(onError).toHaveBeenLastCalledWith(true);
  expect(loadSidebarPreferences('alice').pending.position).toBe('right');
  window.dispatchEvent(new Event('online')); await settle();
  expect(patch).toHaveBeenCalledTimes(2);
  expect(onError).toHaveBeenLastCalledWith(false);
  expect(loadSidebarPreferences('alice').pending).toEqual({});
  expect(useAppStore.getState().sidebarPosition).toBe('right');
});

it('ignores late responses when the signed-in account changes', async () => {
  let finish!: (preferences: SidebarPreferences) => void;
  const get = vi.spyOn(postpeckerApi, 'getSidebarPreferences').mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const patch = vi.spyOn(postpeckerApi, 'patchSidebarPreferences');
  const sync = startSidebarPreferencesSync('alice', 'alice-session', vi.fn()); stop = sync.stop;
  useAppStore.setState({ sessionToken: 'bob-session' }); useAppStore.getState().setSidebarPreferencesOwner('bob');
  sync.stop();
  finish({ ...defaults, position: 'right', expandedByWorkspace: { ws: { private: true } } }); await settle();
  expect(get.mock.calls[0]?.[0]?.aborted).toBe(true);
  expect(useAppStore.getState().sidebarPosition).toBe('left');
  expect(useAppStore.getState().sidebarExpandedByWorkspace).toEqual({});
  expect(patch).not.toHaveBeenCalled();
});

it('syncs theme, density and layout together and restores them only for their account', async () => {
  let remote = { ...defaults };
  vi.spyOn(postpeckerApi, 'getSidebarPreferences').mockImplementation(async () => remote);
  const patch = vi.spyOn(postpeckerApi, 'patchSidebarPreferences').mockImplementation(async changes => { remote = mergeSidebarPreferences(remote, changes); return remote; });
  stop = startSidebarPreferencesSync('alice', 'alice-session', vi.fn()).stop; await settle();
  useAppStore.getState().setTheme('dark'); useAppStore.getState().setDensity('comfortable'); useAppStore.getState().setResponseLayout('stacked');
  await vi.advanceTimersByTimeAsync(400);
  expect(patch.mock.calls[0]?.[0]).toEqual({ theme: 'dark', density: 'comfortable', responseLayout: 'stacked' });
  expect(loadSidebarPreferences('alice').preferences).toMatchObject({ theme: 'dark', density: 'comfortable', responseLayout: 'stacked' });
  useAppStore.getState().setSidebarPreferencesOwner('bob');
  expect(useAppStore.getState()).toMatchObject({ themePreference: 'system', density: 'compact', responseLayout: 'split' });
  useAppStore.getState().setSidebarPreferencesOwner('alice');
  expect(useAppStore.getState()).toMatchObject({ themePreference: 'dark', density: 'comfortable', responseLayout: 'stacked' });
});

it('preserves a newer appearance choice while acknowledging an earlier save', () => {
  useAppStore.getState().setSidebarPreferencesOwner('alice');
  useAppStore.getState().setTheme('dark');
  const sent = useAppStore.getState().sidebarPendingPreferences;
  useAppStore.getState().setTheme('light'); useAppStore.getState().setDensity('comfortable');
  useAppStore.getState().applySidebarPreferences('alice', { ...defaults, theme: 'dark' }, sent);
  expect(useAppStore.getState()).toMatchObject({ themePreference: 'light', density: 'comfortable', sidebarPendingPreferences: { theme: 'light', density: 'comfortable' } });
});
