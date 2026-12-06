import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { compareJson } from './api/comparison.js';
import { applyVisualTests, readVisualTests, type VisualAssertion } from './api/visualTests.js';
import { ResponseComparison } from './components/ResponseComparison.js';
import type { RunResult } from './contracts/index.js';
import { RequestDefinitionSchema } from './contracts/index.js';
import { loadStoredTabs, useAppStore } from './store/useAppStore.js';
import { queryClient } from './api/queryClient.js';
import { getSessionToken, setSessionToken, postpeckerApi } from './api/client.js';
import { executeRequestRun } from './api/runner.js';

const row: VisualAssertion = { id: 'safe', kind: 'exists', target: 'data.email', expected: '', enabled: true };
describe('Added features: hostile inputs and data integrity', () => {
  it('bounds comparison depth and output size instead of exhausting the browser', () => {
    let nested: unknown = 1;
    for (let i = 0; i < 200; i++) nested = { child: nested };
    expect(() => compareJson({}, { nested })).toThrow();
    expect(() => compareJson([], Array.from({ length: 2000 }, (_, i) => i))).toThrow();
    expect(() => compareJson({}, JSON.parse('{"__proto__":{"polluted":true}}'))).not.toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('preserves handwritten scripts byte for byte, including embedded marker text', () => {
    const original = '\nconst documentation = `\n// --- BEGIN VISUAL TESTS ---\nkeep this\n// --- END VISUAL TESTS ---\n`;\npm.test("manual",()=>{});\n';
    const code = applyVisualTests(original, [row]);
    expect(code.endsWith(original)).toBe(true);
    expect(applyVisualTests(code, [row])).toBe(code);
    const edited = code.replace('throw new Error', 'console.log("manual edit"); throw new Error');
    expect(() => applyVisualTests(edited, [row])).toThrow();
    expect(() => readVisualTests(edited)).toThrow();
  });
  it('rejects malformed or duplicate assertion metadata and excessive assertions', () => {
    expect(() => applyVisualTests('', [row, row])).toThrow();
    expect(() => applyVisualTests('', Array.from({ length: 101 }, (_, i) => ({ ...row, id: String(i) })))).toThrow();
    expect(() => readVisualTests('// --- BEGIN VISUAL TESTS ---\n// silkkite-assertions: %ZZ\n// --- END VISUAL TESTS ---')).toThrow();
  });
  it('never reads inherited JSON properties as fields and does not execute injected expected values', () => {
    const checks: boolean[] = [];
    const rows = [{ ...row, target: 'constructor.name', kind: 'jsonPath' as const, expected: 'Object' }, { ...row, id: 'second', target: 'toString' }];
    const pm = { test: (_name: string, fn: () => void) => { try { fn(); checks.push(true); } catch { checks.push(false); } }, response: { json: () => ({}) } };
    new Function('pm', applyVisualTests('', rows))(pm);
    expect(checks).toEqual([false, false]);
  });
  it('escapes hostile API response content and refuses oversized bodies', () => {
    const body = JSON.stringify({ html: '<img src=x onerror="globalThis.hacked=true">' });
    const markup = renderToStaticMarkup(createElement(ResponseComparison, { current: { bodyText: body, statusCode: 200, timings: { totalMs: 2 } }, baselines: [{ id: 'b', label: '<script>bad()</script>', body: '{}', status: 200 }] }));
    expect(markup).not.toContain('<img');
    expect(markup).not.toContain('<script>');
    const oversized = renderToStaticMarkup(createElement(ResponseComparison, { current: { bodyText: 'x'.repeat(300_000), statusCode: 200, timings: { totalMs: 1 } }, baselines: [{ id: 'b', label: 'baseline', body: '{}', status: 200 }] }));
    expect(oversized).toContain('too large');
    expect(oversized.length).toBeLessThan(10000);
  });
  it('clears session responses and collections and preserves dirty drafts across workspace changes', () => {
    const previous = useAppStore.getState();
    try {
      const request = RequestDefinitionSchema.parse({ id: 'integrity', workspaceId: 'ws-one', collectionId: 'collection', name: 'Do not lose' });
      useAppStore.setState({ openTabs: [], activeWorkspaceId: 'ws-one', responsesByRequestId: {}, sessionToken: null });
      useAppStore.getState().openRequestTab(request);
      useAppStore.getState().updateActiveDraft((draft) => ({ ...draft, name: 'Unsaved change' }));
      const submitted = useAppStore.getState().openTabs[0]!.draft;
      useAppStore.getState().updateActiveDraft((draft) => ({ ...draft, name: 'Edited during save' }));
      useAppStore.getState().markTabSaved({ ...submitted, version: 2 }, submitted);
      expect(useAppStore.getState().openTabs[0]?.draft.name).toBe('Edited during save');
      expect(useAppStore.getState().openTabs[0]?.dirty).toBe(true);
      useAppStore.getState().setActiveWorkspaceId('ws-two');
      useAppStore.getState().setActiveWorkspaceId('ws-one');
      expect(useAppStore.getState().openTabs[0]?.draft.name).toBe('Edited during save');
      useAppStore.setState({ responsesByRequestId: { private: { bodyText: 'secret' } as never }, openCollectionTabs: ['private'], activeEnvironmentId: 'private' });
      queryClient.setQueryData(['history', 'private'], { secret: 'old session' });
      useAppStore.getState().setAuthToken(null);
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
      expect(useAppStore.getState().responsesByRequestId).toEqual({});
      expect(useAppStore.getState().openCollectionTabs).toEqual([]);
      expect(useAppStore.getState().activeEnvironmentId).toBeNull();
    } finally { useAppStore.setState(previous); }
  });

  it('does not retry an expired authenticated mutation anonymously', async () => {
    const previousToken = getSessionToken();
    setSessionToken('expired');
    const mocked = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ code: 'INVALID_TOKEN' }), { status: 401 }));
    try {
      await expect(postpeckerApi.createWorkspace({ name: 'private', visibility: 'team' })).rejects.toThrow();
      expect(mocked).toHaveBeenCalledTimes(1);
    } finally { mocked.mockRestore(); setSessionToken(previousToken); }
  });

  it('discards responses arriving after the session changes', async () => {
    const previousToken = getSessionToken();
    setSessionToken('session-one');
    let complete!: (response: Response) => void;
    const mocked = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise((resolve) => { complete = resolve; }));
    try {
      const pending = postpeckerApi.listHistory('private');
      setSessionToken('session-two');
      complete(new Response('{"items":[{"secret":"private"}]}', { status: 200 }));
      await expect(pending).rejects.toThrow('Session changed');
    } finally { mocked.mockRestore(); setSessionToken(previousToken); }
  });

  it('rejects a response when the session changes while its body is loading', async () => {
    const previousToken = getSessionToken();
    setSessionToken('headers-session');
    let complete!: (value: unknown) => void;
    const mocked = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: () => new Promise((resolve) => { complete = resolve; }) } as Response);
    try {
      const pending = postpeckerApi.listHistory('private');
      await vi.waitFor(() => expect(complete).toBeTypeOf('function'));
      setSessionToken('body-session');
      complete({ items: [{ secret: 'previous user' }] });
      await expect(pending).rejects.toThrow('Session changed');
    } finally { mocked.mockRestore(); setSessionToken(previousToken); }
  });

  it('ignores corrupted persisted tabs while retaining valid dirty drafts', () => {
    const draft = RequestDefinitionSchema.parse({ id: 'valid', workspaceId: 'ws', collectionId: 'col', name: 'Keep me' });
    const tabs = { openTabs: [null, 'bad', { id: 'missing-draft' }, { id: 'wrong', draft }, { id: 'valid', draft, savedVersion: 1, dirty: true }], activeTabId: 'missing', openCollectionTabs: [null, 10, 'col'], activeCollectionTabId: 'missing' };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(tabs) });
    try {
      const restored = loadStoredTabs();
      expect(restored.openTabs).toHaveLength(1);
      expect(restored.openTabs[0]).toMatchObject({ id: 'valid', dirty: true });
      expect(restored.activeTabId).toBeNull();
      expect(restored.activeCollectionTabId).toBeNull();
      expect(restored.openCollectionTabs).toEqual(['col']);
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps tab-closing actions inside the current workspace', () => {
    const previous = useAppStore.getState();
    try {
      const draft = (id: string, workspaceId: string) => RequestDefinitionSchema.parse({ id, workspaceId, collectionId: 'col', name: id });
      const tabs = [draft('current', 'ws-a'), draft('other', 'ws-b')].map((value) => ({ id: value.id, draft: value, savedVersion: 1, dirty: true }));
      useAppStore.setState({ openTabs: tabs, activeWorkspaceId: 'ws-a', activeTabId: 'current' });
      useAppStore.getState().closeTab('current');
      expect(useAppStore.getState().activeTabId).toBeNull();
      expect(useAppStore.getState().openTabs[0]?.id).toBe('other');
      useAppStore.setState({ openTabs: tabs, activeTabId: 'current' });
      useAppStore.getState().closeOtherTabs({ kind: 'request', id: 'current' });
      expect(useAppStore.getState().openTabs).toHaveLength(2);
      useAppStore.getState().closeAllTabs();
      expect(useAppStore.getState().openTabs.map((tab) => tab.id)).toEqual(['other']);
    } finally { useAppStore.setState(previous); }
  });

  it('does not restore a completed run into a logged-out session', async () => {
    const previous = useAppStore.getState();
    let complete!: (result: RunResult) => void;
    const mocked = vi.spyOn(postpeckerApi, 'executeViaBackend').mockImplementation(() => new Promise((resolve) => { complete = resolve; }));
    try {
      useAppStore.setState({ sessionToken: 'before-logout', responsesByRequestId: {} });
      const request = RequestDefinitionSchema.parse({ id: 'late-run', workspaceId: 'ws', collectionId: 'col', name: 'Late', urlTemplate: 'https://example.test' });
      const pending = executeRequestRun({ request, executionMode: 'backend-runner', environmentVariables: [] });
      useAppStore.getState().setAuthToken(null);
      complete({ bodyText: 'sensitive' } as RunResult);
      expect(await pending).toBeNull();
      expect(useAppStore.getState().responsesByRequestId).toEqual({});
    } finally { mocked.mockRestore(); useAppStore.setState(previous); }
  });
});
