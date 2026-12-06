import { z } from 'zod';

export const VisualAssertionSchema = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum(['status', 'latency', 'header', 'jsonPath', 'exists']),
  target: z.string().max(512),
  expected: z.string().max(4096),
  enabled: z.boolean(),
});
export type VisualAssertion = z.infer<typeof VisualAssertionSchema>;
const RowsSchema = z.array(VisualAssertionSchema).max(100).refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, 'Assertion IDs must be unique.');
const BEGIN = '// --- BEGIN VISUAL TESTS ---\n';
const END = '// --- END VISUAL TESTS ---';

function managedBlock(code: string): { rows: VisualAssertion[]; remaining: string } | null {
  if (!code.startsWith(BEGIN)) {
    if (code.startsWith('// silkkite-assertions:')) throw new Error('Visual test metadata is outside its managed block.');
    return null;
  }
  const end = code.indexOf(`\n${END}\n`);
  const endAtEof = code.endsWith(`\n${END}`) ? code.length - END.length - 1 : -1;
  const endIndex = end >= 0 ? end : endAtEof;
  if (endIndex < 0) throw new Error('Visual test block is incomplete; your script was preserved.');
  const blockEnd = endIndex + END.length + 1;
  const metadata = code.slice(BEGIN.length, endIndex).match(/^\/\/ silkkite-assertions: ([^\n]+)\n/);
  if (!metadata || metadata[1]!.length > 2_000_000) throw new Error('Visual test metadata is missing or too large; your script was preserved.');
  const rows = RowsSchema.parse(JSON.parse(decodeURIComponent(metadata[1]!)));
  if (buildVisualTestsBlock(rows) !== code.slice(0, blockEnd)) throw new Error('The generated visual test block was edited manually. Preserve those edits or remove the block before using the builder.');
  let remaining = code.slice(blockEnd);
  if (remaining.startsWith('\n\n')) remaining = remaining.slice(2);
  return { rows, remaining };
}

export function readVisualTests(code: string): VisualAssertion[] {
  return managedBlock(code)?.rows ?? [];
}

export function visualTestName(row: VisualAssertion): string {
  return `Visual: ${row.kind === 'status' ? `Status is ${row.expected}` : row.kind === 'latency' ? `Response under ${row.expected} ms` : row.kind === 'header' ? `Header ${row.target} contains ${row.expected}` : row.kind === 'exists' ? `JSON ${row.target} exists` : `JSON ${row.target} equals ${row.expected}`}`;
}

function buildVisualTestsBlock(rows: VisualAssertion[]): string {
  const parsed = RowsSchema.parse(rows);
  const generated = parsed.filter((row) => row.enabled).map((row) => {
    let check: string;
    if (row.kind === 'status' || row.kind === 'latency') {
      const number = Number(row.expected);
      if (!row.expected.trim() || !Number.isFinite(number) || (row.kind === 'status' ? !Number.isInteger(number) || number < 100 || number > 599 : number <= 0)) {
        throw new Error(row.kind === 'status' ? 'Status must be an integer between 100 and 599.' : 'Response time must be greater than zero.');
      }
      check = row.kind === 'status' ? `pm.response.code === ${number}` : `pm.response.responseTime < ${number}`;
    } else {
      if (!row.target.trim()) throw new Error('Enter a header name or JSON path.');
      if (row.kind === 'header') {
        check = `pm.response.headers.some(h => h.name.toLowerCase() === ${JSON.stringify(row.target.trim().toLowerCase())} && h.value.includes(${JSON.stringify(row.expected)}))`;
      } else {
        if (!/^(?:\$\.)?[\w-]+(?:(?:\.[\w-]+)|(?:\[\d+\]))*$/.test(row.target.trim())) throw new Error('Use a JSON path such as data.email or items[0].id.');
        const parts = row.target.trim().replace(/^\$\./, '').replace(/\[(\d+)\]/g, '.$1').split('.');
        const accessor = `(() => { let value = pm.response.json(); for (const key of ${JSON.stringify(parts)}) { if (value === null || typeof value !== "object" || !Object.prototype.hasOwnProperty.call(value, key)) return undefined; value = value[key]; } return value; })()`;
        check = row.kind === 'exists' ? `${accessor} !== undefined` : `String(${accessor}) === ${JSON.stringify(row.expected)}`;
      }
    }
    const name = visualTestName(row);
    return `pm.test(${JSON.stringify(name)}, () => { if (!(${check})) throw new Error(${JSON.stringify(name)}); });`;
  });
  return `${BEGIN}// silkkite-assertions: ${encodeURIComponent(JSON.stringify(parsed))}\n${generated.join('\n')}\n${END}`;
}

export function applyVisualTests(code: string, rows: VisualAssertion[]): string {
  const existing = managedBlock(code);
  const block = buildVisualTestsBlock(rows);
  const remaining = existing ? existing.remaining : code;
  return remaining ? `${block}\n\n${remaining}` : block;
}
