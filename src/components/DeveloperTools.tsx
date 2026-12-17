import { useEffect, useRef, useState } from 'react';
import { Braces, Check, Copy, Database, Download, FileUp, LockKeyhole, Search, Undo2, WandSparkles, X, ChevronRight, ChevronDown } from 'lucide-react';
import type { Node } from 'jsonc-parser';
import { Button } from '../ui/index.js';
import type { ToolRequest, ToolResult } from '../tools/formatters.js';
import './developer-tools.css';

const JSON_SAMPLE = '{"service":"SilkKite","healthy":true,"version":1,"regions":["Mumbai","Frankfurt"],"metrics":{"latency":128,"requests":2400}}';
const SQL_SAMPLE = "select u.id, u.name, count(r.id) as requests from users u left join requests r on r.user_id = u.id where u.active = true group by u.id, u.name order by requests desc limit 20;";
const fieldClass = 'tool-select';

function JsonBranch({ node, source, name, depth = 0, expanded }: { node: Node; source: string; name?: string; depth?: number; expanded: boolean }) {
  const [open, setOpen] = useState(expanded || depth === 0);
  const container = node.type === 'object' || node.type === 'array';
  const children = node.children ?? [];
  const [limit, setLimit] = useState(100);
  if (node.type === 'property') return <JsonBranch node={children[1]!} source={source} name={children[0]!.value} depth={depth} expanded={expanded} />;
  return <div className="tool-tree-node" style={{ paddingLeft: depth ? 16 : 0 }}>
    {container ? <><button className="tool-tree-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{name !== undefined && <span className="tool-json-key">{JSON.stringify(name)}: </span>}<span>{node.type === 'array' ? '[' : '{'}</span><span className="tool-tree-count">{children.length} {node.type === 'array' ? 'items' : 'keys'}</span>{!open && (node.type === 'array' ? ']' : '}')}</button>{open && <><div>{children.slice(0, limit).map((child, index) => <JsonBranch key={child.offset} node={child} source={source} depth={depth + 1} name={node.type === 'array' ? String(index) : undefined} expanded={expanded} />)}{children.length > limit && <Button size="sm" onClick={() => setLimit(limit + 100)}>Show next 100</Button>}</div><div className="tool-tree-close">{node.type === 'array' ? ']' : '}'}</div></>}</> : <div className="tool-tree-value">{name !== undefined && <span className="tool-json-key">{JSON.stringify(name)}: </span>}<span className={`tool-json-${node.type}`}>{source.slice(node.offset, node.offset + node.length)}</span></div>}
  </div>;
}

export function DeveloperTools({ initialKind = 'json', initialInput = '', publicPage = false }: { initialKind?: 'json' | 'sql'; initialInput?: string; publicPage?: boolean }) {
  const [kind, setKind] = useState(initialKind);
  const [inputs, setInputs] = useState({ json: initialKind === 'json' ? initialInput : '', sql: initialKind === 'sql' ? initialInput : '' });
  const input = inputs[kind];
  const [result, setResult] = useState<ToolResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [indent, setIndent] = useState(2);
  const [dialect, setDialect] = useState<ToolRequest['dialect']>('postgresql');
  const [keywordCase, setKeywordCase] = useState<ToolRequest['keywordCase']>('upper');
  const [view, setView] = useState<'code' | 'tree'>('code');
  const [expanded, setExpanded] = useState(false);
  const [treeVersion, setTreeVersion] = useState(0);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [schema, setSchema] = useState('');
  const [search, setSearch] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const output = useRef<HTMLTextAreaElement>(null);
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const undo = useRef<string | null>(null);
  const operation = useRef(0);
  function cancel() { operation.current++; worker.current?.terminate(); worker.current = null; clearTimeout(timer.current); setBusy(false); }
  useEffect(() => () => { worker.current?.terminate(); clearTimeout(timer.current); }, []);
  function edit(value: string) { cancel(); setInputs(current => ({ ...current, [kind]: value })); setResult(null); setNotice(''); }
  function run(action: ToolRequest['action']) {
    cancel(); setNotice(''); setBusy(true);
    const id = operation.current;
    const instance = new Worker(new URL('../tools/formatter.worker.ts', import.meta.url), { type: 'module' });
    worker.current = instance;
    const stop = () => { clearTimeout(timer.current); instance.terminate(); setBusy(false); };
    instance.onmessage = (event: MessageEvent<{ result?: ToolResult; error?: string }>) => {
      if (id !== operation.current) return;
      stop();
      if (event.data.error) { setResult(null); setNotice(event.data.error); return; }
      const next = event.data.result!;
      setResult(next);
      if (next.offset !== undefined) { editor.current?.focus(); editor.current?.setSelectionRange(next.offset, next.offset + Math.max(1, next.length ?? 1)); }
    };
    instance.onerror = () => { if (id !== operation.current) return; stop(); setNotice('The formatter could not load. Reload this page and try again.'); };
    timer.current = setTimeout(() => { if (id !== operation.current) return; stop(); setNotice('Processing took too long. Try a smaller selection or a simpler schema.'); }, 5000);
    instance.postMessage({ kind, input, action, indent, dialect, keywordCase, schema: kind === 'json' && schemaOpen ? schema : undefined } satisfies ToolRequest);
  }
  async function copy() { try { await navigator.clipboard.writeText(result?.output ?? ''); setNotice('Copied to clipboard.'); } catch { setNotice('Clipboard access is unavailable. Select the output and copy it.'); } }
  function download() { const url = URL.createObjectURL(new Blob([result?.output ?? ''], { type: kind === 'json' ? 'application/json' : 'text/plain' })); const link = document.createElement('a'); link.href = url; link.download = `formatted.${kind}`; link.click(); URL.revokeObjectURL(url); setNotice('Download ready.'); }
  function find() {
    if (!search || !output.current) return;
    const text = result?.output ?? '';
    const start = output.current.selectionEnd;
    let at = text.toLowerCase().indexOf(search.toLowerCase(), start);
    if (at < 0) at = text.toLowerCase().indexOf(search.toLowerCase());
    if (at < 0) { setNotice('No matches found.'); return; }
    setView('code'); output.current.focus(); output.current.setSelectionRange(at, at + search.length);
  }
  const hasOutput = Boolean(result?.output);
  const matches = search && result?.output ? result.output.toLowerCase().split(search.toLowerCase()).length - 1 : 0;
  return <section className={`developer-tools feature-surface ${publicPage ? 'tools-public' : ''}`} aria-label="Developer tools">
    <header className="feature-heading"><div><div className="feature-eyebrow">DEVELOPER TOOLS</div><h1>{kind === 'json' ? 'JSON formatter & validator' : 'SQL formatter'}</h1><p>{kind === 'json' ? 'Make sense of your data. Format, inspect and validate in one place.' : 'Give your queries room to breathe. Clean, consistent SQL in seconds.'}</p></div><span className="tool-privacy"><LockKeyhole size={14} />Processed on your device</span></header>
    <div className="tool-tabs" aria-label="Choose a tool">{([['json', Braces, 'JSON formatter'], ['sql', Database, 'SQL formatter']] as const).map(([key, Icon, label]) => <button key={key} aria-pressed={kind === key} onClick={() => { cancel(); setKind(key); setResult(null); setNotice(''); setSearch(''); undo.current = null; }}><Icon size={17} />{label}</button>)}</div>
    <div className="tool-toolbar"><div className="tool-options"><label>Indent<select className={fieldClass} value={indent} onChange={e => { cancel(); setIndent(Number(e.target.value)); setResult(null); }}><option value={2}>2 spaces</option><option value={4}>4 spaces</option></select></label>{kind === 'sql' ? <><label>Dialect<select className={fieldClass} value={dialect} onChange={e => { cancel(); setDialect(e.target.value as typeof dialect); setResult(null); }}><option value="postgresql">PostgreSQL</option><option value="mysql">MySQL</option><option value="sqlite">SQLite</option><option value="transactsql">SQL Server</option><option value="sql">Standard SQL</option></select></label><label>Keywords<select className={fieldClass} value={keywordCase} onChange={e => { cancel(); setKeywordCase(e.target.value as typeof keywordCase); setResult(null); }}><option value="upper">UPPERCASE</option><option value="lower">lowercase</option><option value="preserve">Keep original</option></select></label></> : <Button size="sm" variant="ghost" aria-expanded={schemaOpen} onClick={() => { cancel(); setSchemaOpen(!schemaOpen); setResult(null); }}>JSON Schema {schemaOpen ? '−' : '+'}</Button>}</div><div className="tool-actions"><Button size="sm" variant="ghost" onClick={() => { undo.current = input; edit(kind === 'json' ? JSON_SAMPLE : SQL_SAMPLE); }}>Try a sample</Button><Button size="sm" onClick={() => file.current?.click()}><FileUp size={15} />Open file</Button><input ref={file} type="file" accept={kind === 'json' ? '.json,application/json,text/plain' : '.sql,text/plain'} hidden onChange={async e => { const selected = e.target.files?.[0]; e.target.value = ''; if (!selected) return; if (selected.size > 2_000_000) { setNotice('This file exceeds the 2 MB limit.'); return; } const id = operation.current; try { const value = await selected.text(); if (id === operation.current) { undo.current = input; edit(value); } } catch { setNotice('Could not read this file. Try opening it again.'); } }} /></div></div>
    {kind === 'json' && schemaOpen && <label className="tool-schema">JSON Schema <span>Draft-07 · local validation · external references are not fetched</span><textarea aria-label="JSON Schema" value={schema} onChange={e => { cancel(); setSchema(e.target.value); setResult(null); }} placeholder={'{"type":"object","required":["id"]}'} spellCheck={false} /></label>}
    <div className="tool-editors"><div className="tool-editor"><div className="tool-editor-header"><span>01 <strong>Input</strong></span><div><span>{input.length.toLocaleString()} characters</span><Button size="sm" variant="ghost" disabled={!input} onClick={() => { undo.current = input; edit(''); }}>Clear</Button><Button size="sm" variant="ghost" disabled={undo.current === null} onClick={() => { if (undo.current !== null) { const previous = undo.current; undo.current = input; edit(previous); } }} aria-label="Undo last replacement"><Undo2 size={14} /></Button></div></div><textarea ref={editor} className="tool-code" aria-label={kind === 'json' ? 'JSON input' : 'SQL input'} value={input} onChange={e => edit(e.target.value)} placeholder={kind === 'json' ? 'Paste your JSON here…' : 'Paste your SQL query here…'} spellCheck={false} autoCapitalize="off" autoCorrect="off" onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run('format'); } }} /><div className="tool-editor-footer"><span>Original input stays untouched</span><span>2 MB limit</span></div></div>
      <div className="tool-editor"><div className="tool-editor-header"><span>02 <strong>Output</strong></span><div>{kind === 'json' && <><button className="tool-view" aria-pressed={view === 'code'} onClick={() => setView('code')}>Code</button><button disabled={!result?.tree} className="tool-view" aria-pressed={view === 'tree'} onClick={() => setView('tree')}>Tree</button></>}<Button size="sm" variant="ghost" disabled={!hasOutput} onClick={copy} aria-label="Copy output"><Copy size={14} /></Button><Button size="sm" variant="ghost" disabled={!hasOutput} onClick={download} aria-label="Download output"><Download size={14} /></Button></div></div>
        {hasOutput ? view === 'tree' && kind === 'json' && result?.tree ? <div className="tool-tree"><Button size="sm" variant="ghost" onClick={() => { setExpanded(!expanded); setTreeVersion(v => v + 1); }}>{expanded ? 'Collapse all' : 'Expand all'}</Button><JsonBranch key={treeVersion} node={result.tree} source={result.output} expanded={expanded} /></div> : <textarea ref={output} className="tool-code" aria-label="Formatted output" value={result?.output ?? ''} readOnly spellCheck={false} /> : <div className="tool-output-empty"><div className="tool-empty-glyph">{kind === 'json' ? '{ }' : 'SQL'}</div><h2>A little clarity goes a long way.</h2><p>Your formatted {kind === 'json' ? 'JSON' : 'query'} will appear here.</p><span>Paste content, then choose Format.</span></div>}
        <div className="tool-editor-footer"><span>{result ? `${result.output.split('\n').length} lines` : 'Ready when you are'}</span>{hasOutput && <button onClick={() => { undo.current = input; edit(result!.output); }}>Use as input</button>}</div></div></div>
    <div className="tool-bottom-bar"><div className="tool-actions"><Button variant="primary" disabled={busy || !input.trim()} onClick={() => run('format')}><WandSparkles size={16} />{busy ? 'Processing…' : kind === 'json' ? 'Format JSON' : 'Format SQL'}</Button>{kind === 'json' && <><Button disabled={busy || !input.trim()} onClick={() => run('minify')}>Minify</Button><Button disabled={busy || !input.trim()} onClick={() => run('validate')}><Check size={15} />Validate</Button></>}<span className="tool-shortcut">⌘ / Ctrl + Enter</span></div>{hasOutput && view === 'code' && <form className="tool-find" onSubmit={e => { e.preventDefault(); find(); }}><Search size={14} /><input aria-label="Find in output" value={search} onChange={e => setSearch(e.target.value)} placeholder="Find in output" /><span>{search ? matches : ''}</span><Button size="sm" type="submit">Next</Button></form>}</div>
    <div aria-live="polite" className={`tool-feedback ${result && !result.valid ? 'is-error' : ''}`}>{notice ? <><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={14} /></button></> : result ? <span>{result.valid && <Check size={15} />}{result.message}</span> : <span><LockKeyhole size={14} />Your content is never uploaded or saved by this tool.</span>}</div>
    {result?.warnings.map(warning => <p key={warning} className="tool-warning">{warning}</p>)}
    <p className="tool-footnote">{kind === 'json' ? 'Strict JSON: comments and trailing commas are reported. Formatting preserves key order, duplicate keys and numeric text.' : 'Formatting improves readability. It does not run queries or verify tables, permissions or database compatibility.'}</p>
  </section>;
}
