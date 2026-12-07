import { useState } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import type { BodyConfig, MultipartField } from '../contracts/index.js';
import { safeUuid } from '../api/client.js';
import { Button } from '../ui/index.js';

type FormBody = Extract<BodyConfig, { mode: 'urlencoded' | 'multipart' }>;
type TextField = Extract<MultipartField, { fieldType: 'text' }>;

function textField(id = safeUuid()): TextField {
  return { id, fieldType: 'text', key: '', value: '', enabled: true };
}

export function updateFormBodyText(entries: MultipartField[], value: string): MultipartField[] {
  const previous = entries.filter((entry): entry is TextField => entry.fieldType === 'text');
  const used = new Set<string>();
  const next = value.split('\n').filter(line => line.trim()).map((line): TextField => {
    const disabled = /^\s*(?:\/\/|#)/.test(line);
    const clean = disabled ? line.replace(/^\s*(?:\/\/|#)\s*/, '') : line;
    const separator = clean.indexOf(':');
    const key = (separator < 0 ? clean : clean.slice(0, separator)).trim();
    const original = previous.find(entry => entry.key === key && !used.has(entry.id));
    if (original) used.add(original.id);
    return { ...original, id: original?.id ?? safeUuid(), fieldType: 'text', key, value: separator < 0 ? '' : clean.slice(separator + 1).trim(), enabled: !disabled };
  });
  let index = 0;
  // Keep file rows in place while replacing the text rows in order.
  const merged = entries.flatMap<MultipartField>(entry => entry.fieldType === 'file' ? [entry] : next[index] ? [next[index++]!] : []);
  return [...merged, ...next.slice(index)];
}

export function FormBodyEditor({ body, onChange, readFile, onError }: {
  body: FormBody;
  onChange: (update: (current: FormBody) => FormBody) => void;
  readFile: (file: File) => Promise<string>;
  onError: (error: string | null) => void;
}) {
  const multipart = body.mode === 'multipart';
  const [emptyId, setEmptyId] = useState(safeUuid);
  const [bulk, setBulk] = useState<string | null>(null);
  const [showContentType, setShowContentType] = useState(false);
  const [loadingIds, setLoadingIds] = useState<string[]>([]);
  const rows: MultipartField[] = multipart ? body.entries : body.entries.map(entry => ({ ...entry, fieldType: 'text' }));
  const change = (update: (entries: MultipartField[]) => MultipartField[]) => onChange(current => {
    const entries = update(current.mode === 'multipart' ? current.entries : current.entries.map(entry => ({ ...entry, fieldType: 'text' })));
    return current.mode === 'multipart' ? { ...current, entries } : {
      ...current,
      entries: entries.flatMap(entry => entry.fieldType === 'text' ? [{ id: entry.id, key: entry.key, value: entry.value, enabled: entry.enabled, description: entry.description }] : []),
    };
  });
  const edit = (id: string, update: (entry: MultipartField) => MultipartField) => {
    if (id === emptyId) setEmptyId(safeUuid());
    change(entries => entries.some(entry => entry.id === id)
      ? entries.map(entry => entry.id === id ? update(entry) : entry)
      : [...entries, update(textField(id))]);
  };
  const add = () => change(entries => [...entries, textField()]);
  const bulkSafe = rows.every(entry => entry.fieldType === 'file' || !/[\r\n:]/.test(entry.key) && !/^\s*(?:\/\/|#)/.test(entry.key) && !/[\r\n]/.test(entry.value) && entry.key.trim() === entry.key && entry.value.trim() === entry.value);

  return <section aria-label={multipart ? 'Form-data fields' : 'URL-encoded fields'} className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-[var(--pp-text-muted)]">
        {multipart ? 'Text and files · 5 MB per file · saved with this request' : 'Fields are encoded automatically. Duplicate keys are preserved.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {multipart ? <label className="flex items-center gap-1.5 text-xs text-[var(--pp-text-muted)]">
          <input type="checkbox" checked={showContentType} onChange={event => setShowContentType(event.target.checked)} />Content type
        </label> : null}
        <Button size="sm" variant="ghost" disabled={bulk === null && !bulkSafe}
          title={!bulkSafe ? 'Use the grid to preserve multiline values, whitespace and special keys.' : undefined}
          onClick={() => setBulk(bulk === null ? rows.flatMap(entry => entry.fieldType === 'text' ? [`${entry.enabled ? '' : '// '}${entry.key}: ${entry.value}`] : []).join('\n') : null)}>
          {bulk === null ? 'Bulk Edit' : 'Key-Value Edit'}
        </Button>
        {bulk === null ? <Button size="sm" onClick={add}><Plus className="h-3.5 w-3.5" />Add row</Button> : null}
      </div>
    </div>
    {bulk !== null ? <div className="space-y-2">
      <p className="text-xs text-[var(--pp-text-muted)]">One key: value per line. Prefix a line with // to disable it.{multipart ? ' File fields stay unchanged; use Key-Value Edit to manage them.' : ''}</p>
      <textarea aria-label="Bulk edit body fields" rows={9} spellCheck={false} value={bulk}
        onChange={event => {
          const value = event.target.value;
          setBulk(value);
          change(entries => updateFormBodyText(entries, value));
        }}
        placeholder={'name: Ada Lovelace\nrole: developer\n// debug: true'}
        className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-3 font-mono text-[13px] leading-6 text-[var(--pp-text)]" />
    </div> : <div className="overflow-x-auto rounded border border-[var(--pp-border)]">
      <table className={`w-full table-fixed border-collapse text-[13px] text-[var(--pp-text)] ${multipart && showContentType ? 'min-w-[820px]' : 'min-w-[620px]'}`}>
        <caption className="sr-only">{multipart ? 'Multipart form-data' : 'URL-encoded form'} body fields</caption>
        <colgroup><col className="w-10" /><col className="w-[27%]" /><col /><col className="w-[24%]" />{multipart && showContentType ? <col className="w-40" /> : null}<col className="w-10" /></colgroup>
        <thead className="bg-[var(--pp-surface-elevated)] text-left text-xs text-[var(--pp-text-muted)]">
          <tr>
            <th scope="col" className="p-2 text-center"><input type="checkbox" aria-label="Enable all body fields"
              disabled={!rows.length} checked={rows.length > 0 && rows.every(entry => entry.enabled)}
              ref={input => { if (input) input.indeterminate = rows.some(entry => entry.enabled) && rows.some(entry => !entry.enabled); }}
              onChange={event => change(entries => entries.map(entry => ({ ...entry, enabled: event.target.checked })))} /></th>
            <th scope="col" className="px-3 py-2 font-medium">Key</th>
            <th scope="col" className="px-3 py-2 font-medium">Value</th>
            <th scope="col" className="px-3 py-2 font-medium">Description</th>
            {multipart && showContentType ? <th scope="col" className="px-3 py-2 font-medium">Content type</th> : null}
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {[...rows, textField(emptyId)].map((entry, index) => {
            const placeholder = entry.id === emptyId;
            const label = `Body field ${index + 1}`;
            const inputClass = 'min-h-10 w-full min-w-0 border-0 bg-transparent px-3 py-2 font-mono text-[13px] text-[var(--pp-text)]';
            const cellClass = 'border-l border-[var(--pp-border)] align-top';
            return <tr key={entry.id} className="border-t border-[var(--pp-border)] hover:bg-[var(--pp-surface-elevated)]/30">
              <td className="text-center align-top"><input type="checkbox" aria-label={`Enable ${label.toLowerCase()}`} checked={entry.enabled}
                disabled={placeholder} className="mt-3.5" onChange={event => edit(entry.id, row => ({ ...row, enabled: event.target.checked }))} /></td>
              <td className={cellClass}>
                <div className="flex items-start">
                  <input aria-label={`${label} key`} placeholder="Key" value={entry.key} className={inputClass}
                    onChange={event => edit(entry.id, row => ({ ...row, key: event.target.value }))} />
                  {multipart ? <select aria-label={`${label} type`} value={entry.fieldType}
                    className="my-1 mr-1 min-h-8 shrink-0 rounded bg-[var(--pp-surface)] px-1 text-xs text-[var(--pp-text-muted)]"
                    onChange={event => edit(entry.id, row => event.target.value === 'file'
                      ? { id: row.id, key: row.key, description: row.description, enabled: row.enabled, fieldType: 'file', fileName: '', mimeType: 'application/octet-stream' }
                      : { id: row.id, key: row.key, description: row.description, enabled: row.enabled, fieldType: 'text', value: '' })}>
                    <option value="text">Text</option><option value="file">File</option>
                  </select> : null}
                </div>
              </td>
              <td className={cellClass}>
                {entry.fieldType === 'text' ? <input aria-label={`${label} value`} placeholder="Value" value={entry.value} className={inputClass}
                  onChange={event => edit(entry.id, row => row.fieldType === 'text' ? { ...row, value: event.target.value } : row)} /> : <div className="flex min-h-10 flex-wrap items-center gap-2 px-3 py-1">
                  <label className="relative flex min-h-8 cursor-pointer items-center gap-1.5 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 text-xs focus-within:outline-2 focus-within:outline-[var(--pp-focus)]">
                    <Upload className="h-3.5 w-3.5" />{loadingIds.includes(entry.id) ? 'Loading…' : 'Select files'}
                    <input type="file" multiple aria-label={`${label} files`} className="sr-only" disabled={loadingIds.includes(entry.id)}
                      onChange={async event => {
                        const files = Array.from(event.target.files ?? []);
                        event.target.value = '';
                        if (!files.length) return;
                        onError(null);
                        setLoadingIds(current => [...current, entry.id]);
                        try {
                          const loaded = await Promise.all(files.map(async file => ({ fileName: file.name, mimeType: file.type || 'application/octet-stream', contentBase64: await readFile(file) })));
                          change(entries => entries.flatMap(row => row.id === entry.id && row.fieldType === 'file'
                            ? loaded.map((file, fileIndex) => ({ ...row, ...file, filePath: undefined, id: fileIndex === 0 ? row.id : safeUuid() })) : [row]));
                        } catch (error) { onError(error instanceof Error ? error.message : 'Could not read the selected files. Try selecting them again.'); }
                        finally { setLoadingIds(current => current.filter(id => id !== entry.id)); }
                      }} />
                  </label>
                  {entry.fileName ? <div className="flex min-w-0 items-center gap-1">
                    <span className="max-w-48 truncate text-xs" title={entry.fileName}>{entry.fileName}</span>
                    <button type="button" aria-label={`Clear ${label.toLowerCase()} file`} className="rounded p-1.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                      onClick={() => edit(entry.id, row => row.fieldType === 'file' ? { ...row, fileName: '', contentBase64: undefined, filePath: undefined } : row)}><X className="h-3.5 w-3.5" /></button>
                  </div> : null}
                </div>}
              </td>
              <td className={cellClass}><input aria-label={`${label} description`} placeholder="Description" value={entry.description ?? ''}
                className={inputClass.replace('font-mono', 'font-sans')} onChange={event => edit(entry.id, row => ({ ...row, description: event.target.value }))} /></td>
              {multipart && showContentType ? <td className={cellClass}><input aria-label={`${label} content type`} placeholder="Automatic"
                value={entry.fieldType === 'file' ? entry.mimeType ?? '' : entry.contentType ?? ''} className={inputClass}
                onChange={event => edit(entry.id, row => row.fieldType === 'text' ? { ...row, contentType: event.target.value || undefined } : { ...row, mimeType: event.target.value || undefined })} /></td> : null}
              <td className={`${cellClass} text-center`}>{!placeholder ? <button type="button" aria-label={`Remove ${label.toLowerCase()}`} className="mt-1 rounded p-2 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                onClick={() => change(entries => entries.filter(row => row.id !== entry.id))}><Trash2 className="h-3.5 w-3.5" /></button> : null}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>}
  </section>;
}
