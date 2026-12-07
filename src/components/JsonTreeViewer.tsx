import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface JsonTreeViewerProps {
  data: unknown;
  indentSize?: 2 | 4;
  wrapLines?: boolean;
  collapseTrigger?: { version: number; collapsed: boolean };
}

interface FlatLine {
  keyPath: string;
  depth: number;
  indent: string;
  keyName?: string;
  isCollapsible?: boolean;
  isCollapsed?: boolean;
  summaryText?: string;
  valueType: 'open-obj' | 'close-obj' | 'open-arr' | 'close-arr' | 'string' | 'number' | 'boolean' | 'null';
  valueText: string;
  trailingComma: boolean;
}

export function JsonTreeViewer({
  data,
  indentSize = 2,
  wrapLines = true,
  collapseTrigger,
}: JsonTreeViewerProps) {
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set());
  const [lastTriggerVersion, setLastTriggerVersion] = useState<number>(0);
  const [visibleLimit, setVisibleLimit] = useState<number>(1500);

  // Sync Expand All / Collapse All trigger from toolbar
  const allCollapsiblePaths = useMemo(() => {
    const paths: string[] = [];
    const walk = (val: unknown, path: string, depth = 0) => {
      if (depth >= 80) return;
      if (Array.isArray(val) && val.length > 0) {
        paths.push(path);
        val.forEach((item, idx) => walk(item, `${path}/${idx}`, depth + 1));
      } else if (val && typeof val === 'object') {
        const entries = Object.entries(val as Record<string, unknown>);
        if (entries.length > 0) {
          paths.push(path);
          entries.forEach(([k, v]) => walk(v, `${path}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, depth + 1));
        }
      }
    };
    walk(data, '$');
    return paths;
  }, [data]);

  if (collapseTrigger && collapseTrigger.version !== lastTriggerVersion) {
    setLastTriggerVersion(collapseTrigger.version);
    if (collapseTrigger.collapsed) {
      // Collapse all nested objects/arrays (keep root '$' open so user sees top-level keys, or collapse all nested)
      const nested = allCollapsiblePaths.filter((p) => p !== '$');
      setCollapsedPaths(new Set(nested.length > 0 ? nested : allCollapsiblePaths));
    } else {
      setCollapsedPaths(new Set());
    }
  }

  const togglePath = (path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const lines = useMemo(() => {
    const out: FlatLine[] = [];
    const unit = ' '.repeat(indentSize);

    const build = (
      val: unknown,
      path: string,
      depth: number,
      keyName: string | undefined,
      trailingComma: boolean,
    ) => {
      const indent = unit.repeat(depth);
      if (depth >= 80 && val !== null && typeof val === 'object') {
        out.push({ keyPath: path, depth, indent, keyName, valueType: 'null', valueText: '[Nested structure — use Raw view to inspect]', trailingComma });
        return;
      }

      if (Array.isArray(val)) {
        if (val.length === 0) {
          out.push({
            keyPath: path,
            depth,
            indent,
            keyName,
            valueType: 'open-arr',
            valueText: '[]',
            trailingComma,
          });
          return;
        }
        const isCollapsed = collapsedPaths.has(path);
        if (isCollapsed) {
          out.push({
            keyPath: path,
            depth,
            indent,
            keyName,
            isCollapsible: true,
            isCollapsed: true,
            summaryText: `[ ... ] // ${val.length} ${val.length === 1 ? 'item' : 'items'}`,
            valueType: 'open-arr',
            valueText: '[',
            trailingComma,
          });
          return;
        }
        out.push({
          keyPath: path,
          depth,
          indent,
          keyName,
          isCollapsible: true,
          isCollapsed: false,
          valueType: 'open-arr',
          valueText: '[',
          trailingComma: false,
        });
        val.forEach((item, idx) => {
          build(item, `${path}/${idx}`, depth + 1, undefined, idx < val.length - 1);
        });
        out.push({
          keyPath: `${path}:close`,
          depth,
          indent,
          valueType: 'close-arr',
          valueText: ']',
          trailingComma,
        });
        return;
      }

      if (val !== null && typeof val === 'object') {
        const entries = Object.entries(val as Record<string, unknown>);
        if (entries.length === 0) {
          out.push({
            keyPath: path,
            depth,
            indent,
            keyName,
            valueType: 'open-obj',
            valueText: '{}',
            trailingComma,
          });
          return;
        }
        const isCollapsed = collapsedPaths.has(path);
        if (isCollapsed) {
          out.push({
            keyPath: path,
            depth,
            indent,
            keyName,
            isCollapsible: true,
            isCollapsed: true,
            summaryText: `{ ... } // ${entries.length} ${entries.length === 1 ? 'key' : 'keys'}`,
            valueType: 'open-obj',
            valueText: '{',
            trailingComma,
          });
          return;
        }
        out.push({
          keyPath: path,
          depth,
          indent,
          keyName,
          isCollapsible: true,
          isCollapsed: false,
          valueType: 'open-obj',
          valueText: '{',
          trailingComma: false,
        });
        entries.forEach(([k, v], idx) => {
          build(v, `${path}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, depth + 1, k, idx < entries.length - 1);
        });
        out.push({
          keyPath: `${path}:close`,
          depth,
          indent,
          valueType: 'close-obj',
          valueText: '}',
          trailingComma,
        });
        return;
      }

      if (typeof val === 'string') {
        out.push({
          keyPath: path,
          depth,
          indent,
          keyName,
          valueType: 'string',
          valueText: JSON.stringify(val),
          trailingComma,
        });
      } else if (typeof val === 'number') {
        out.push({
          keyPath: path,
          depth,
          indent,
          keyName,
          valueType: 'number',
          valueText: String(val),
          trailingComma,
        });
      } else if (typeof val === 'boolean') {
        out.push({
          keyPath: path,
          depth,
          indent,
          keyName,
          valueType: 'boolean',
          valueText: String(val),
          trailingComma,
        });
      } else {
        out.push({
          keyPath: path,
          depth,
          indent,
          keyName,
          valueType: 'null',
          valueText: 'null',
          trailingComma,
        });
      }
    };

    build(data, '$', 0, undefined, false);
    return out;
  }, [data, indentSize, collapsedPaths]);

  const valueColorClass = (type: FlatLine['valueType']) => {
    switch (type) {
      case 'string':
        return 'text-[var(--pp-code-string)]';
      case 'number':
        return 'text-[var(--pp-code-number)]';
      case 'boolean':
        return 'text-[var(--pp-code-boolean)]';
      case 'null':
        return 'text-[var(--pp-code-null)]';
      default:
        return 'text-[var(--pp-text-muted)]';
    }
  };

  const visibleLines = lines.length > visibleLimit ? lines.slice(0, visibleLimit) : lines;
  const remainingLines = lines.length - visibleLines.length;

  return (
    <div
      className={`response-code rounded-lg bg-[var(--sk-code-surface)] font-mono ${
        wrapLines ? 'overflow-x-hidden' : 'overflow-x-auto'
      }`}
    >
      <div className="py-1.5">
        {visibleLines.map((line, index) => (
          <div
            key={`${line.keyPath}-${index}`}
            className="response-line group flex items-start px-2 hover:bg-[var(--pp-surface-elevated)]/60"
          >
            {/* Line Number Gutter */}
            <span className="mr-2 w-8 shrink-0 select-none text-right response-line-number tabular-nums">
              {index + 1}
            </span>

            {/* Collapse / Expand Chevron Gutter */}
            <span className="mr-1 flex h-5 w-4 shrink-0 items-center justify-center">
              {line.isCollapsible ? (
                <button
                  type="button"
                  onClick={() => togglePath(line.keyPath)}
                  title={line.isCollapsed ? 'Expand object/array' : 'Collapse object/array'}
                  aria-label={`${line.isCollapsed ? 'Expand' : 'Collapse'} ${line.keyName ?? 'object/array'}`}
                  aria-expanded={!line.isCollapsed}
                  className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-border)] hover:text-[var(--pp-text)]"
                >
                  {line.isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              ) : null}
            </span>

            {/* Indented Code Line */}
            <div
              className={`min-w-0 flex-1 ${
                wrapLines ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'whitespace-pre'
              }`}
            >
              <span>{line.indent}</span>
              {line.keyName !== undefined ? (
                <>
                  <span className="text-[var(--pp-code-key)]">{JSON.stringify(line.keyName)}</span>
                  <span className="text-[var(--pp-text-muted)]">: </span>
                </>
              ) : null}
              {line.isCollapsed && line.summaryText ? (
                <button
                  type="button"
                  onClick={() => togglePath(line.keyPath)}
                  className="inline rounded bg-[var(--pp-surface-elevated)] px-1.5 py-0.5 text-[11px] text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                >
                  {line.summaryText}
                </button>
              ) : (
                <span className={valueColorClass(line.valueType)}>{line.valueText}</span>
              )}
              {line.trailingComma ? <span className="text-[var(--pp-text-muted)]">,</span> : null}
            </div>
          </div>
        ))}
        {remainingLines > 0 ? (
          <div className="flex items-center justify-between border-t border-[var(--pp-border)] px-3 py-2 text-[11px] text-[var(--pp-text-muted)]">
            <span>Showing {visibleLines.length.toLocaleString()} of {lines.length.toLocaleString()} lines</span>
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + 1500)}
              className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--pp-text)] hover:opacity-90"
            >
              Show 1,500 more lines ({remainingLines.toLocaleString()} remaining)
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
