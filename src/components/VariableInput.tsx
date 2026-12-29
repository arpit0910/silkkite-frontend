import { useMemo, useRef, useState } from 'react';
import type { VariableEntry } from '../contracts/index.js';

export interface ResolvedVarSuggestion {
  key: string;
  value: string;
  scope: 'environment' | 'collection' | 'global' | 'dynamic';
  isSecret?: boolean;
}

const DYNAMIC_SUGGESTIONS: ResolvedVarSuggestion[] = [
  { key: '$guid', value: 'Random UUID v4', scope: 'dynamic' },
  { key: '$randomUUID', value: 'Random UUID v4', scope: 'dynamic' },
  { key: '$uuid', value: 'Random UUID v4', scope: 'dynamic' },
  { key: '$timestamp', value: 'Unix epoch seconds', scope: 'dynamic' },
  { key: '$isoTimestamp', value: 'ISO-8601 UTC timestamp', scope: 'dynamic' },
  { key: '$randomInt', value: 'Random integer (0–1000)', scope: 'dynamic' },
  { key: '$randomEmail', value: 'Random email address', scope: 'dynamic' },
  { key: '$randomBoolean', value: 'true or false', scope: 'dynamic' },
  { key: '$randomHexColor', value: '#rrggbb hex color', scope: 'dynamic' },
];

export function buildVariableSuggestions(
  envVars: VariableEntry[],
  collectionVars: VariableEntry[],
  globalVars: VariableEntry[],
): ResolvedVarSuggestion[] {
  const seen = new Set<string>();
  const out: ResolvedVarSuggestion[] = [];

  const pushScope = (list: VariableEntry[], scope: 'environment' | 'collection' | 'global') => {
    for (const v of [...list].reverse()) {
      if (!v.enabled || !v.key || seen.has(v.key)) continue;
      seen.add(v.key);
      out.push({ key: v.key, value: v.localOverride || v.value, scope, isSecret: v.isSecret });
    }
  };

  pushScope(envVars, 'environment');
  pushScope(collectionVars, 'collection');
  pushScope(globalVars, 'global');
  for (const dyn of DYNAMIC_SUGGESTIONS) {
    if (!seen.has(dyn.key)) out.push(dyn);
  }
  return out;
}

interface VariableInputProps {
  value: string;
  onChange: (next: string) => void;
  suggestions: ResolvedVarSuggestion[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function VariableInput({
  value,
  onChange,
  suggestions,
  placeholder,
  ariaLabel,
  className = '',
}: VariableInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [triggerIdx, setTriggerIdx] = useState<number>(-1);
  const [activeIndex, setActiveIndex] = useState(0);

  const unresolvedVars = useMemo(() => {
    const known = new Set(suggestions.map((s) => s.key));
    const missing: string[] = [];
    const regex = /\{\{\s*([^}\s]+)\s*\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(value)) !== null) {
      const k = m[1]!;
      if (!known.has(k) && !missing.includes(k)) missing.push(k);
    }
    return missing;
  }, [value, suggestions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return suggestions.slice(0, 12);
    return suggestions.filter((s) => s.key.toLowerCase().includes(q)).slice(0, 12);
  }, [query, suggestions]);

  const syncAutocomplete = (nextVal: string, cursorPos: number) => {
    const before = nextVal.slice(0, cursorPos);
    const openPos = before.lastIndexOf('{{');
    const closePos = before.lastIndexOf('}}');
    if (openPos >= 0 && openPos > closePos) {
      const partial = before.slice(openPos + 2);
      if (!/\s/.test(partial)) {
        setTriggerIdx(openPos);
        setQuery(partial);
        setActiveIndex(0);
        setOpen(true);
        return;
      }
    }
    setOpen(false);
  };

  const applySuggestion = (item: ResolvedVarSuggestion) => {
    const el = inputRef.current;
    const cursorPos = el?.selectionStart ?? value.length;
    const start = triggerIdx >= 0 ? triggerIdx : cursorPos;
    const after = value.slice(cursorPos).startsWith('}}') ? value.slice(cursorPos + 2) : value.slice(cursorPos);
    const next = `${value.slice(0, start)}{{${item.key}}}${after}`;
    onChange(next);
    setOpen(false);
    requestAnimationFrame(() => {
      if (!el) return;
      const pos = start + item.key.length + 4;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="relative flex-1 min-w-0">
      <input
        ref={inputRef}
        type="text"
        aria-label={ariaLabel}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          syncAutocomplete(e.target.value, e.target.selectionStart ?? e.target.value.length);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || filtered.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => (i + 1) % filtered.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            applySuggestion(filtered[activeIndex] ?? filtered[0]!);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={`w-full rounded border bg-[var(--pp-surface)] px-2.5 text-xs text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] focus:outline-none ${
          unresolvedVars.length > 0
            ? 'border-[var(--pp-warning)]/70 focus:border-[var(--pp-warning)]'
            : 'border-[var(--pp-border)] focus:border-[var(--pp-accent)]'
        } ${className}`}
      />
      {unresolvedVars.length > 0 ? (
        <span
          title={`Unresolved variable(s): ${unresolvedVars.join(', ')}`}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded bg-[var(--pp-warning-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--pp-warning)]"
        >
          ?{unresolvedVars[0]}
        </span>
      ) : null}
      {open && filtered.length > 0 ? (
        <div className="absolute left-0 top-full z-40 mt-1 max-h-56 w-80 overflow-y-auto rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface)] p-1 shadow-xl">
          {filtered.map((item, idx) => (
            <button
              key={`${item.scope}-${item.key}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applySuggestion(item);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[11px] ${
                idx === activeIndex ? 'bg-[var(--pp-accent)]/15 text-[var(--pp-text)]' : 'hover:bg-[var(--pp-surface-2)]'
              }`}
            >
              <span className="truncate font-mono font-semibold text-[var(--pp-accent)]">{`{{${item.key}}}`}</span>
              <span className="flex items-center gap-1.5 truncate">
                <span className="max-w-[120px] truncate font-mono text-[10px] text-[var(--pp-text-muted)]">
                  {item.isSecret ? '••••••' : item.value}
                </span>
                <span className="rounded bg-[var(--pp-bg)] px-1 py-0.5 text-[9px] uppercase text-[var(--pp-text-muted)]">
                  {item.scope === 'environment' ? 'ENV' : item.scope === 'collection' ? 'COL' : item.scope === 'global' ? 'GLB' : 'DYN'}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
