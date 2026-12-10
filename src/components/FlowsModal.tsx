import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Play, Plus, Trash2, X, XCircle } from 'lucide-react';
import type { Environment, RequestDefinition, VariableEntry } from '../contracts/index.js';
import { Badge, Button, methodTone } from '../ui/index.js';
import { postpeckerApi, safeUuid } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { extractJsonPathValue } from './ResponseInspector.js';
import { uiPrompt } from './DialogModal.js';
import { RunReportModal } from './RunReportModal.js';

interface FlowStep {
  id: string;
  requestId: string;
  extractPath: string;
  saveVar: string;
  expectedStatus: string;
}

interface FeatureTestSuite {
  id: string;
  name: string;
  initialVariables: VariableEntry[];
  steps: FlowStep[];
}

interface StepTrace {
  stepId: string;
  name: string;
  method: string;
  url: string;
  statusCode: number | null;
  ms: number;
  passed: boolean;
  extracted?: string;
  error?: string;
}

interface FlowsModalProps {
  open: boolean;
  onClose: () => void;
  requests: RequestDefinition[];
  environments: Environment[];
}

function loadFeatureTests(workspaceId: string, requests: RequestDefinition[]): FeatureTestSuite[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`silkkite:feature-tests:${workspaceId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as FeatureTestSuite[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [
    {
      id: 'suite-default',
      name: 'End-to-End Feature Test',
      initialVariables: [
        { id: 'ftv-1', key: 'token', value: '', isSecret: true, enabled: true },
      ],
      steps: requests[0]
        ? [{ id: 'step-1', requestId: requests[0].id, extractPath: '', saveVar: '', expectedStatus: '200' }]
        : [],
    },
  ];
}

function saveFeatureTests(workspaceId: string, suites: FeatureTestSuite[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`silkkite:feature-tests:${workspaceId}`, JSON.stringify(suites));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function FlowsModal({ open, onClose, requests, environments }: FlowsModalProps) {
  const { activeEnvironmentId, activeWorkspaceId } = useAppStore();
  const [suites, setSuites] = useState<FeatureTestSuite[]>(() => loadFeatureTests(activeWorkspaceId, requests));
  const [activeSuiteId, setActiveSuiteId] = useState<string>(() => suites[0]?.id ?? 'suite-default');
  const [running, setRunning] = useState(false);
  const [traces, setTraces] = useState<StepTrace[]>([]);
  const [openReportOnComplete, setOpenReportOnComplete] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [runTimestamps, setRunTimestamps] = useState<{ startedAt?: string; finishedAt?: string }>({});

  useEffect(() => {
    const loaded = loadFeatureTests(activeWorkspaceId, requests);
    setSuites(loaded);
    setActiveSuiteId((prev) => (loaded.some((s) => s.id === prev) ? prev : (loaded[0]?.id ?? 'suite-default')));
    setTraces([]);
  }, [activeWorkspaceId, requests]);

  if (!open) return null;

  const activeSuite = suites.find((s) => s.id === activeSuiteId) ?? suites[0]!;
  const activeEnv = environments.find((e) => e.id === activeEnvironmentId);

  const updateSuites = (updater: (prev: FeatureTestSuite[]) => FeatureTestSuite[]) => {
    setSuites((prev) => {
      const next = updater(prev);
      saveFeatureTests(activeWorkspaceId, next);
      return next;
    });
  };

  const updateActiveSuite = (updater: (suite: FeatureTestSuite) => FeatureTestSuite) => {
    updateSuites((prev) => prev.map((s) => (s.id === activeSuite.id ? updater(s) : s)));
  };

  const runFeatureTest = async () => {
    setRunning(true);
    setTraces([]);
    const startedAt = new Date().toISOString();
    setRunTimestamps({ startedAt });
    const runtimeVars = new Map<string, VariableEntry>();
    for (const v of activeEnv?.variables ?? []) {
      if (v.enabled && v.key.trim()) runtimeVars.set(v.key.trim(), v);
    }
    for (const v of activeSuite.initialVariables) {
      if (v.enabled && v.key.trim()) runtimeVars.set(v.key.trim(), v);
    }

    const out: StepTrace[] = [];

    for (const step of activeSuite.steps) {
      const req = requests.find((r) => r.id === step.requestId);
      if (!req) continue;
      try {
        const res = await postpeckerApi.executeViaBackend({
          request: req,
          environmentId: activeEnv?.id,
          environmentVariables: Array.from(runtimeVars.values()),
          collectionVariables: [],
          globalVariables: [],
          iterationData: {},
          executionMode: 'backend-runner',
        });
        let extractedStr: string | undefined;
        if (step.extractPath.trim() && step.saveVar.trim() && res.bodyText) {
          try {
            const parsed = JSON.parse(res.bodyText);
            const ex = extractJsonPathValue(parsed, step.extractPath.trim());
            if (ex.found) {
              extractedStr = typeof ex.value === 'object' ? JSON.stringify(ex.value) : String(ex.value);
              runtimeVars.set(step.saveVar.trim(), {
                id: `flow-${Date.now()}`,
                key: step.saveVar.trim(),
                value: extractedStr,
                enabled: true,
                isSecret: false,
              });
            }
          } catch {
            // ignore non-JSON extract
          }
        }
        const expected = step.expectedStatus.trim() ? Number(step.expectedStatus) : null;
        const passed = res.status === 'completed' && (expected === null || res.statusCode === expected);
        out.push({
          stepId: step.id,
          name: req.name,
          method: req.method,
          url: req.urlTemplate,
          statusCode: res.statusCode,
          ms: Math.round(res.timings.totalMs),
          passed,
          extracted: extractedStr ? `${step.saveVar}=${extractedStr}` : undefined,
          error: res.error?.message,
        });
        setTraces([...out]);
        if (!passed) break;
      } catch (err) {
        out.push({
          stepId: step.id,
          name: req.name,
          method: req.method,
          url: req.urlTemplate,
          statusCode: null,
          ms: 0,
          passed: false,
          error: err instanceof Error ? err.message : 'Step failed',
        });
        setTraces([...out]);
        break;
      }
    }
    setRunTimestamps((prev) => ({ ...prev, finishedAt: new Date().toISOString() }));
    setRunning(false);
    if (openReportOnComplete && out.length > 0) {
      setReportOpen(true);
    }
  };

  const allPassed = traces.length > 0 && traces.length === activeSuite.steps.length && traces.every((t) => t.passed);
  const anyFailed = traces.some((t) => !t.passed);

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { onClose(); } }}
      aria-modal="true"
      aria-label="Feature Tests and API Flows"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col space-y-4 overflow-y-auto rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="m-0 text-base font-bold text-[var(--pp-text)]">Feature Tests &amp; API Flows</h2>
            <p className="m-0 text-xs text-[var(--pp-text-muted)]">
              Group requests into independent end-to-end feature tests (e.g. Login → Create Profile → Update → MPIN) with custom tokens &amp; variables, separate from collections.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close feature tests"
            onClick={onClose}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Suite Selector Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--pp-text-muted)]">Suite:</span>
            <select
              aria-label="Select Feature Test Suite"
              value={activeSuite.id}
              onChange={(e) => {
                setActiveSuiteId(e.target.value);
                setTraces([]);
              }}
              className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)]"
            >
              {suites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.steps.length} steps)
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const name = await uiPrompt('New Feature Test Suite', { defaultValue: 'Onboarding Flow Test' });
                if (!name?.trim()) return;
                const nextSuite: FeatureTestSuite = {
                  id: safeUuid(),
                  name: name.trim(),
                  initialVariables: [],
                  steps: requests[0]
                    ? [{ id: safeUuid(), requestId: requests[0].id, extractPath: '', saveVar: '', expectedStatus: '200' }]
                    : [],
                };
                updateSuites((prev) => [...prev, nextSuite]);
                setActiveSuiteId(nextSuite.id);
                setTraces([]);
              }}
            >
              <Plus className="h-3 w-3" /> New Suite
            </Button>
            {suites.length > 1 ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const remaining = suites.filter((s) => s.id !== activeSuite.id);
                  updateSuites(() => remaining);
                  setActiveSuiteId(remaining[0]!.id);
                  setTraces([]);
                }}
              >
                <Trash2 className="h-3 w-3 text-[var(--pp-danger)]" /> Delete Suite
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-[var(--pp-text-muted)]">
              <input
                type="checkbox"
                checked={openReportOnComplete}
                onChange={(e) => setOpenReportOnComplete(e.target.checked)}
              />
              <span>View final report</span>
            </label>
            <Button size="sm" variant="primary" disabled={running || activeSuite.steps.length === 0} onClick={() => void runFeatureTest()}>
              <Play className="h-3 w-3" /> {running ? 'Running Feature Test…' : 'Run Feature Test'}
            </Button>
          </div>
        </div>

        {/* Initial Tokens & Variables */}
        <div className="space-y-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-semibold text-[var(--pp-text)]">Initial Tokens &amp; Variables</span>
              <span className="ml-2 text-[11px] text-[var(--pp-text-muted)]">
                Injected before Step #1 (overrides active Environment; updated by extracted step values)
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                updateActiveSuite((s) => ({
                  ...s,
                  initialVariables: [
                    ...s.initialVariables,
                    { id: safeUuid(), key: '', value: '', isSecret: false, enabled: true },
                  ],
                }))
              }
            >
              <Plus className="h-3 w-3" /> Add Variable
            </Button>
          </div>
          {activeSuite.initialVariables.length === 0 ? (
            <p className="m-0 text-[11px] text-[var(--pp-text-muted)]">
              No custom initial variables set. Click &ldquo;Add Variable&rdquo; to pass tokens, emails, passwords, or IDs.
            </p>
          ) : (
            <div className="space-y-1.5">
              {activeSuite.initialVariables.map((v, vIdx) => (
                <div key={v.id} className="grid grid-cols-12 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={v.enabled}
                    onChange={(e) =>
                      updateActiveSuite((s) => ({
                        ...s,
                        initialVariables: s.initialVariables.map((item, i) =>
                          i === vIdx ? { ...item, enabled: e.target.checked } : item,
                        ),
                      }))
                    }
                    className="col-span-1"
                  />
                  <input
                    type="text"
                    placeholder="variableKey (e.g. mpin)"
                    value={v.key}
                    onChange={(e) =>
                      updateActiveSuite((s) => ({
                        ...s,
                        initialVariables: s.initialVariables.map((item, i) =>
                          i === vIdx ? { ...item, key: e.target.value } : item,
                        ),
                      }))
                    }
                    className="col-span-4 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]"
                  />
                  <input
                    type={v.isSecret ? 'password' : 'text'}
                    placeholder="value"
                    value={v.value}
                    onChange={(e) =>
                      updateActiveSuite((s) => ({
                        ...s,
                        initialVariables: s.initialVariables.map((item, i) =>
                          i === vIdx ? { ...item, value: e.target.value } : item,
                        ),
                      }))
                    }
                    className="col-span-5 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)]"
                  />
                  <label className="col-span-1 flex items-center gap-1 text-[10px] text-[var(--pp-text-muted)]">
                    <input
                      type="checkbox"
                      checked={v.isSecret}
                      onChange={(e) =>
                        updateActiveSuite((s) => ({
                          ...s,
                          initialVariables: s.initialVariables.map((item, i) =>
                            i === vIdx ? { ...item, isSecret: e.target.checked } : item,
                          ),
                        }))
                      }
                    />
                    Sec
                  </label>
                  <button
                    type="button"
                    aria-label="Remove variable"
                    onClick={() =>
                      updateActiveSuite((s) => ({
                        ...s,
                        initialVariables: s.initialVariables.filter((_, i) => i !== vIdx),
                      }))
                    }
                    className="col-span-1 flex justify-end text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)] dark:hover:text-[var(--pp-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Flow Steps */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--pp-text)]">Flow Steps (Ordered Sequence)</span>
            <Button
              size="sm"
              variant="secondary"
              disabled={requests.length === 0}
              onClick={() =>
                updateActiveSuite((s) => ({
                  ...s,
                  steps: [
                    ...s.steps,
                    { id: safeUuid(), requestId: requests[0]!.id, extractPath: '', saveVar: '', expectedStatus: '200' },
                  ],
                }))
              }
            >
              <Plus className="h-3 w-3" /> Add Step
            </Button>
          </div>
          {activeSuite.steps.map((step, idx) => (
            <div
              key={step.id}
              className="grid items-center gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5 md:grid-cols-12"
            >
              <div className="flex items-center gap-1 md:col-span-1">
                <span className="font-mono font-bold text-[var(--pp-text-muted)]">#{idx + 1}</span>
                <div className="flex flex-col">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      updateActiveSuite((s) => {
                        const copy = [...s.steps];
                        [copy[idx - 1], copy[idx]] = [copy[idx]!, copy[idx - 1]!];
                        return { ...s, steps: copy };
                      })
                    }
                    className="text-[var(--pp-text-muted)] hover:text-[var(--pp-text)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === activeSuite.steps.length - 1}
                    onClick={() =>
                      updateActiveSuite((s) => {
                        const copy = [...s.steps];
                        [copy[idx], copy[idx + 1]] = [copy[idx + 1]!, copy[idx]!];
                        return { ...s, steps: copy };
                      })
                    }
                    className="text-[var(--pp-text-muted)] hover:text-[var(--pp-text)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <select
                value={step.requestId}
                onChange={(e) =>
                  updateActiveSuite((s) => ({
                    ...s,
                    steps: s.steps.map((st, i) => (i === idx ? { ...st, requestId: e.target.value } : st)),
                  }))
                }
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 text-[var(--pp-text)] md:col-span-4"
              >
                {requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.method} {r.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="extractPath (e.g. data.token)"
                value={step.extractPath}
                onChange={(e) =>
                  updateActiveSuite((s) => ({
                    ...s,
                    steps: s.steps.map((st, i) => (i === idx ? { ...st, extractPath: e.target.value } : st)),
                  }))
                }
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)] md:col-span-3"
              />
              <input
                type="text"
                placeholder="saveVar"
                value={step.saveVar}
                onChange={(e) =>
                  updateActiveSuite((s) => ({
                    ...s,
                    steps: s.steps.map((st, i) => (i === idx ? { ...st, saveVar: e.target.value } : st)),
                  }))
                }
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)] md:col-span-2"
              />
              <input
                type="text"
                placeholder="200"
                title="Expected HTTP status"
                value={step.expectedStatus}
                onChange={(e) =>
                  updateActiveSuite((s) => ({
                    ...s,
                    steps: s.steps.map((st, i) => (i === idx ? { ...st, expectedStatus: e.target.value } : st)),
                  }))
                }
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1 font-mono text-[var(--pp-text)] md:col-span-1"
              />
              <button
                type="button"
                aria-label="Remove step"
                onClick={() =>
                  updateActiveSuite((s) => ({
                    ...s,
                    steps: s.steps.filter((_, i) => i !== idx),
                  }))
                }
                className="flex justify-end text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)] dark:hover:text-[var(--pp-danger)] md:col-span-1"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Execution Trace */}
        {traces.length > 0 ? (
          <div className="space-y-2 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-[var(--pp-text)]">
                {allPassed ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--pp-success)]" />
                ) : anyFailed ? (
                  <XCircle className="h-4 w-4 text-[var(--pp-danger)]" />
                ) : null}
                <span>
                  {allPassed
                    ? `Feature Test Passed (${traces.length}/${activeSuite.steps.length} steps)`
                    : anyFailed
                      ? `Feature Test Failed at Step #${traces.length}`
                      : 'Execution Trace'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => setReportOpen(true)}>
                  View Final Report
                </Button>
                <Badge tone={allPassed ? 'success' : anyFailed ? 'danger' : 'info'}>
                  {allPassed ? 'PASS' : anyFailed ? 'FAIL' : 'RUNNING'}
                </Badge>
              </div>
            </div>
            {traces.map((t, idx) => (
              <div key={`${t.stepId}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pp-border)] pt-1.5">
                <div className="flex items-center gap-2">
                  <Badge tone={t.passed ? 'success' : 'danger'}>{t.passed ? 'PASS' : 'FAIL'}</Badge>
                  <span className="font-medium text-[var(--pp-text)]">
                    #{idx + 1} {t.name}
                  </span>
                  {t.extracted ? (
                    <span className="font-mono text-[10px] text-[var(--pp-success)]">{t.extracted}</span>
                  ) : null}
                  {t.error ? <span className="text-[10px] text-[var(--pp-danger)]">{t.error}</span> : null}
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <Badge tone={methodTone('GET')}>{t.statusCode ?? 'ERR'}</Badge>
                  <span className="text-[var(--pp-text-muted)]">{t.ms} ms</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <RunReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={activeSuite.name}
        startedAt={runTimestamps.startedAt}
        finishedAt={runTimestamps.finishedAt}
        items={traces.map((t, idx) => ({
          index: idx + 1,
          method: t.method,
          name: t.name,
          url: t.url,
          statusCode: t.statusCode,
          durationMs: t.ms,
          passed: t.passed,
          detail: t.extracted,
          error: t.error ?? null,
        }))}
      />
    </div>
  );
}
