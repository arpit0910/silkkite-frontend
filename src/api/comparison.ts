export interface JsonChange {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  before?: unknown;
  after?: unknown;
}

export const MAX_COMPARISON_BODY_CHARS = 250_000;
export class ComparisonLimitError extends Error {}

function validateComparisonTree(value: unknown): void {
  const pending = [{ value, depth: 0 }];
  const seen = new WeakSet<object>();
  let count = 0;
  while (pending.length) {
    const item = pending.pop()!;
    if (++count > 10_000 || item.depth > 64) throw new ComparisonLimitError('Response structure is too large or too deeply nested to compare safely.');
    if (item.value === null || typeof item.value !== 'object') continue;
    if (seen.has(item.value)) throw new ComparisonLimitError('Circular response data cannot be compared.');
    seen.add(item.value);
    for (const child of Object.values(item.value)) {
      pending.push({ value: child, depth: item.depth + 1 });
      if (pending.length > 10_000) throw new ComparisonLimitError('Response structure is too large to compare safely.');
    }
  }
}

/** JSON Pointer paths keep keys containing dots or slashes unambiguous. */
export function compareJson(before: unknown, after: unknown, ignored: string[] = []): JsonChange[] {
  validateComparisonTree(before);
  validateComparisonTree(after);
  const changes: JsonChange[] = [];
  const escape = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');
  const visit = (a: unknown, b: unknown, path: string) => {
    if (ignored.includes(path) || Object.is(a, b)) return;
    const aArray = Array.isArray(a);
    const bArray = Array.isArray(b);
    if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && aArray === bArray) {
      const left = a as Record<string, unknown>;
      const right = b as Record<string, unknown>;
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
        if (changes.length >= 500) throw new ComparisonLimitError('More than 500 field changes. Narrow the response before comparing.');
        const next = `${path}/${escape(key)}`;
        if (ignored.includes(next)) continue;
        if (!Object.hasOwn(right, key)) changes.push({ path: next, kind: 'removed', before: left[key] });
        else if (!Object.hasOwn(left, key)) changes.push({ path: next, kind: 'added', after: right[key] });
        else visit(left[key], right[key], next);
      }
    } else changes.push({ path: path || '/', kind: 'changed', before: a, after: b });
  };
  visit(before, after, '');
  return changes;
}
