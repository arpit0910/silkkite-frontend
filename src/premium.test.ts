import { describe, expect, it } from 'vitest';
import { compareJson } from './api/comparison.js';
import { applyVisualTests, readVisualTests, type VisualAssertion } from './api/visualTests.js';
import { buildVariableSuggestions } from './components/VariableInput.js';
import { isFailedRun } from './components/WorkspaceDashboard.js';
import { resolveUrlPreview } from './components/RequestEditor.js';
import type { RunResult, VariableEntry } from './contracts/index.js';
import { RequestDefinitionSchema } from './contracts/index.js';
import { useAppStore } from './store/useAppStore.js';

describe('premium workspace workflows', () => {
  it('compares JSON structurally, including arrays, nulls, escaped keys and exclusions', () => {
    expect(compareJson({ a: 1, b: null, items: [1, 2], stamp: 1, 'a/b': true }, { items: [1], a: '1', b: {}, stamp: 2, 'a/b': false, added: null }, ['/stamp'])).toEqual([
      { path: '/a', kind: 'changed', before: 1, after: '1' },
      { path: '/b', kind: 'changed', before: null, after: {} },
      { path: '/items/1', kind: 'removed', before: 2 },
      { path: '/a~1b', kind: 'changed', before: true, after: false },
      { path: '/added', kind: 'added', after: null },
    ]);
    expect(compareJson({ z: 2, a: { timestamp: 1 } }, { a: { timestamp: 2 }, z: 2 }, ['/a'])).toEqual([]);
  });

  it('restores visual assertions from saved scripts and preserves hand-written code on repeated apply', () => {
    const rows: VisualAssertion[] = [{ id: 'one', kind: 'exists', target: 'items[0].email', expected: '', enabled: true }];
    const original = 'pm.test("custom check", () => {});';
    const code = applyVisualTests(original, rows);
    expect(readVisualTests(code)).toEqual(rows);
    expect(applyVisualTests(code, rows)).toBe(code);
    const removed = applyVisualTests(code, []);
    expect(removed).toContain(original);
    expect(removed).not.toContain('pm.response.json()');
    expect(readVisualTests(removed)).toEqual([]);
    expect(readVisualTests(original)).toEqual([]);
    expect(() => readVisualTests('// silkkite-assertions: broken')).toThrow();
    const tricky = [{ ...rows[0]!, kind: 'jsonPath' as const, expected: '// --- END VISUAL TESTS ---' }];
    const trickyCode = applyVisualTests(original, tricky);
    expect(applyVisualTests(trickyCode, tricky)).toBe(trickyCode);
  });

  it('executes generated checks with sandbox response shapes and safely quotes user input', () => {
    const rows: VisualAssertion[] = [
      { id: 'status', kind: 'status', target: '', expected: '200', enabled: true },
      { id: 'time', kind: 'latency', target: '', expected: '500', enabled: true },
      { id: 'header', kind: 'header', target: 'Content-Type', expected: 'json', enabled: true },
      { id: 'field', kind: 'jsonPath', target: 'items[0].email', expected: 'a"; throw new Error("injected")', enabled: true },
      { id: 'missing', kind: 'exists', target: 'missing.child', expected: '', enabled: true },
      { id: 'disabled', kind: 'status', target: '', expected: 'invalid', enabled: false },
    ];
    const outcomes: boolean[] = [];
    const pm = {
      test: (_name: string, callback: () => void) => { try { callback(); outcomes.push(true); } catch { outcomes.push(false); } },
      response: { code: 200, responseTime: 499, headers: [{ name: 'content-type', value: 'application/json' }], json: () => ({ items: [{ email: rows[3]!.expected }] }) },
    };
    new Function('pm', applyVisualTests('', rows))(pm);
    expect(outcomes).toEqual([true, true, true, true, false]);
    expect(() => applyVisualTests('', [{ ...rows[0]!, expected: '200garbage' }])).toThrow('Status');
    expect(() => applyVisualTests('', [{ ...rows[1]!, expected: '0' }])).toThrow('greater than zero');
    expect(() => applyVisualTests('', [{ ...rows[4]!, target: 'data;alert(1)' }])).toThrow('JSON path');
  });

  it('uses execution precedence and local overrides while masking secrets in URL previews', () => {
    const variable = (value: string, extra = {}): VariableEntry => ({ id: value, key: 'host', value, enabled: true, isSecret: false, ...extra });
    const suggestions = buildVariableSuggestions([variable('first'), variable('env', { localOverride: 'local' })], [variable('collection')], [variable('global')]);
    expect(suggestions.find((item) => item.key === 'host')).toMatchObject({ value: 'local', scope: 'environment' });
    expect(suggestions.some((item) => item.key === '$randomUUID')).toBe(true);
    expect(resolveUrlPreview('{{host}}', [], [], {}, [variable('secret', { isSecret: true })])).toMatchObject({ resolvedUrl: '••••••', unresolved: [] });
  });

  it('flags HTTP and assertion failures while keeping cancellations separate', () => {
    const run = { status: 'completed', statusCode: 200, assertions: [] } as unknown as RunResult;
    expect(isFailedRun(run)).toBe(false);
    expect(isFailedRun({ ...run, statusCode: 500 })).toBe(true);
    expect(isFailedRun({ ...run, assertions: [{ id: 'check', name: 'check', passed: false, durationMs: 0 }] })).toBe(true);
    expect(isFailedRun({ ...run, status: 'cancelled', statusCode: null })).toBe(false);
  });

  it('opens requests and collections from Home while preserving unsaved drafts', () => {
    const previous = useAppStore.getState();
    try {
      const request = RequestDefinitionSchema.parse({ id: 'dashboard-request', workspaceId: 'ws', collectionId: 'col', name: 'Profile' });
      useAppStore.setState({ sidebarTab: 'overview', openTabs: [], openCollectionTabs: [] });
      useAppStore.getState().openRequestTab(request);
      expect(useAppStore.getState().sidebarTab).toBe('collections');
      useAppStore.getState().updateActiveDraft((draft) => ({ ...draft, name: 'Unsaved profile' }));
      useAppStore.getState().setSidebarTab('overview');
      useAppStore.getState().openRequestTab(request);
      expect(useAppStore.getState().openTabs[0]?.draft.name).toBe('Unsaved profile');
      useAppStore.getState().setSidebarTab('overview');
      useAppStore.getState().openCollectionTab('col');
      expect(useAppStore.getState().sidebarTab).toBe('collections');
    } finally { useAppStore.setState(previous); }
  });
});
