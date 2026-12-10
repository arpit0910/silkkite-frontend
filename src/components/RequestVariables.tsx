import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Collection, Environment, VariableEntry } from '../contracts/index.js';
import { ApiClientError, postpeckerApi, safeUuid } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { buildVariableSuggestions } from './VariableInput.js';
import { Button } from '../ui/index.js';

type Scope = 'environment' | 'collection' | 'global';

export function RequestVariables({ collection, environment, names }: {
  collection?: Collection; environment?: Environment; names: string[];
}) {
  const queryClient = useQueryClient();
  const { activeWorkspaceId, globalVariablesByWorkspace, setGlobalVariables, userRole } = useAppStore();
  const globals = globalVariablesByWorkspace[activeWorkspaceId] ?? [];
  const suggestions = new Map(buildVariableSuggestions(environment?.variables ?? [], collection?.variables ?? [], globals).map(item => [item.key, item]));
  const [editing, setEditing] = useState<{ key: string; scope: Scope; value: string; secret: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ key: string; scope: Scope } | null>(null);
  const readOnly = userRole === 'VIEWER' || userRole === 'TESTER' || Boolean(collection && (collection.isJoined || collection.workspaceId !== activeWorkspaceId));
  if (!names.length) return null;

  const save = async () => {
    if (!editing || saving || readOnly) return;
    const edit = editing;
    setSaving(true); setError(null); setSaved(null);
    try {
      const current = edit.scope === 'environment' ? environment?.variables : edit.scope === 'collection' ? collection?.variables : globals;
      if (!current) throw new Error('Select an available variable scope.');
      const existing = current.find(item => item.key === edit.key);
      if (existing?.secretRef) throw new Error('Change this managed secret in workspace settings.');
      const variable: VariableEntry = { ...existing, id: existing?.id ?? safeUuid(), key: edit.key, value: edit.value, enabled: true, isSecret: edit.secret };
      // An explicit edit replaces any local override for this value.
      delete variable.localOverride;
      const variables = [...current.filter(item => item.key !== edit.key), variable];
      if (edit.scope === 'environment' && environment) {
        const updated = await postpeckerApi.saveEnvironment({ ...environment, variables });
        queryClient.setQueriesData<{ items: Environment[] }>({ queryKey: ['environments', activeWorkspaceId] }, old => old ? { ...old, items: old.items.map(item => item.id === updated.id ? updated : item) } : old);
      } else if (edit.scope === 'collection' && collection) {
        const updated = await postpeckerApi.updateCollection(collection.id, { variables, expectedVersion: collection.version });
        queryClient.setQueriesData<{ items: Collection[] }>({ queryKey: ['workspace-tree', activeWorkspaceId] }, old => old ? { ...old, items: old.items.map(item => item.id === updated.id ? updated : item) } : old);
      } else {
        setGlobalVariables(activeWorkspaceId, variables);
      }
      setSaved({ key: edit.key, scope: edit.scope }); setEditing(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        await queryClient.invalidateQueries({ queryKey: [edit.scope === 'environment' ? 'environments' : 'workspace-tree', activeWorkspaceId] });
        setError('This scope changed elsewhere. Review the latest values and retry your edit.');
      } else setError(err instanceof Error ? err.message : 'Could not save this variable.');
    }
    finally { setSaving(false); }
  };

  const missing = names.filter(key => !suggestions.has(key));
  const createMissing = async () => {
    if (!collection || !missing.length || saving || readOnly) return;
    setSaving(true); setError(null);
    try {
      const variables = [...collection.variables];
      for (const key of missing) {
        const index = variables.findIndex(item => item.key === key);
        if (index >= 0) variables[index] = { ...variables[index]!, enabled: true };
        else variables.push({ id: safeUuid(), key, value: '', enabled: true, isSecret: false });
      }
      const updated = await postpeckerApi.updateCollection(collection.id, { variables, expectedVersion: collection.version });
      queryClient.setQueriesData<{ items: Collection[] }>({ queryKey: ['workspace-tree', activeWorkspaceId] }, old => old ? { ...old, items: old.items.map(item => item.id === updated.id ? updated : item) } : old);
      setSaved({ key: 'Variables', scope: 'collection' });
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create variables.'); }
    finally { setSaving(false); }
  };

  return <div className="space-y-2 border-b border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-3 text-xs" aria-label="Request variables">
    <div className="flex items-center justify-between gap-2"><span className="font-medium">Variables</span><span role="status" className="text-[var(--pp-text-muted)]">{saving ? editing ? `Saving ${editing.key}…` : 'Creating variables…' : saved ? `${saved.key} · ${saved.scope === 'global' ? 'Saved on this device' : 'Saved'}` : ''}</span></div>
    <div className="flex flex-wrap gap-2">{names.map(key => {
      const resolved = suggestions.get(key);
      const scope = resolved?.scope;
      const source = scope === 'environment' ? environment?.variables : scope === 'collection' ? collection?.variables : globals;
      const managed = source?.find(item => item.key === key)?.secretRef;
      const label = scope === 'environment' ? `Environment · ${environment?.name}` : scope === 'collection' ? `Collection · ${collection?.name}` : scope === 'global' ? 'Global · this device' : scope === 'dynamic' ? 'Generated at runtime' : 'Not set';
      return <button key={key} type="button" aria-label={`Edit variable ${key}`} disabled={readOnly || saving || scope === 'dynamic' || Boolean(managed)} onClick={() => {
        setError(null); setSaved(null);
        setEditing({ key, scope: scope && scope !== 'dynamic' ? scope : environment ? 'environment' : collection ? 'collection' : 'global', value: resolved?.isSecret ? '' : resolved?.value ?? '', secret: resolved?.isSecret ?? false });
      }} className="flex max-w-full flex-col gap-1 rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface)] px-3 py-2 text-left hover:bg-[var(--pp-surface-elevated)] disabled:cursor-default">
        <span className="flex flex-wrap items-center gap-x-2"><code className="font-semibold">{`{{${key}}}`}</code><span className="variable-value">{resolved?.isSecret ? '••••••••' : resolved?.value || 'Not set'}</span></span>
        <span className="text-[var(--pp-text-muted)]">{label}{managed ? ' · Managed secret' : ''}</span>
      </button>;
    })}</div>
    {missing.length && collection && !readOnly ? <Button size="sm" disabled={saving} onClick={() => void createMissing()}>Create {missing.length} missing collection {missing.length === 1 ? 'variable' : 'variables'}</Button> : null}
    {error && !editing ? <p role="alert" className="text-[var(--pp-danger)]">{error}</p> : null}
    {editing ? <form className="variable-editor space-y-3" aria-label={`Edit ${editing.key}`} onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2"><strong>{`{{${editing.key}}}`}</strong><label className="flex items-center gap-2">Save to<select aria-label="Variable scope" disabled={saving} value={editing.scope} onChange={event => { setError(null); setEditing({ ...editing, scope: event.target.value as Scope }); }} className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1">{environment ? <option value="environment">Environment · {environment.name}</option> : null}{collection ? <option value="collection">Collection · {collection.name}</option> : null}<option value="global">Global · this device</option></select></label></div>
      <label className="block space-y-1"><span>{editing.secret ? 'New secret value' : 'Value'}</span><input autoFocus aria-label={`Set value for ${editing.key}`} type={editing.secret ? 'password' : 'text'} autoComplete="off" disabled={saving} value={editing.value} onChange={event => setEditing({ ...editing, value: event.target.value })} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 font-mono" /></label>
      {editing.scope === 'collection' && environment?.variables.some(item => item.enabled && item.key === editing.key) ? <p className="text-[var(--pp-warning)]">The environment value takes precedence for this request.</p> : null}
      {editing.scope === 'global' && (environment?.variables.some(item => item.enabled && item.key === editing.key) || collection?.variables.some(item => item.enabled && item.key === editing.key)) ? <p className="text-[var(--pp-warning)]">An environment or collection value takes precedence for this request.</p> : null}
      {error ? <p role="alert" className="text-[var(--pp-danger)]">{error}</p> : null}
      <div className="flex items-center gap-2"><Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : error ? 'Retry save' : 'Save variable'}</Button><Button size="sm" variant="ghost" disabled={saving} onClick={() => { setEditing(null); setError(null); }}>Cancel</Button></div>
    </form> : null}
  </div>;
}
