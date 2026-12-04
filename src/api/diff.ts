export interface DiffLine {
  kind: 'same' | 'add' | 'remove';
  text: string;
}

/**
 * Computes a line-by-line diff between two text blocks using LCS.
 * Falls back to a simple block diff if combined lines exceed 600 to keep UI responsive.
 */
export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split('\n');
  const b = afterText.split('\n');
  if (a.length + b.length > 600) {
    return [
      ...a.map((text) => ({ kind: 'remove' as const, text })),
      ...b.map((text) => ({ kind: 'add' as const, text })),
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i]![j] = a[i] === b[j] ? 1 + dp[i + 1]![j + 1]! : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i]! });
      i += 1;
      j += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      out.push({ kind: 'remove', text: a[i]! });
      i += 1;
    } else {
      out.push({ kind: 'add', text: b[j]! });
      j += 1;
    }
  }
  while (i < m) {
    out.push({ kind: 'remove', text: a[i]! });
    i += 1;
  }
  while (j < n) {
    out.push({ kind: 'add', text: b[j]! });
    j += 1;
  }
  return out;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function templatizeValue(val: unknown, keyHint = ''): unknown {
  if (typeof val === 'string') {
    if (UUID_RE.test(val)) return '{{$uuid}}';
    if (EMAIL_RE.test(val)) return '{{$randomEmail}}';
    if (ISO_TS_RE.test(val)) return '{{$isoTimestamp}}';
    if (HEX_COLOR_RE.test(val)) return '{{$randomHexColor}}';
    if (/^(full_?name|name|author|username)$/i.test(keyHint)) return '{{$randomName}}';
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => templatizeValue(item));
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = templatizeValue(v, k);
    }
    return out;
  }
  return val;
}

export function templatizeJsonAsFakerMock(rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    return JSON.stringify(templatizeValue(parsed), null, 2);
  } catch {
    return rawBody;
  }
}
