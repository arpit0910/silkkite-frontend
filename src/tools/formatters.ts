import { applyEdits, createScanner, format as formatJson, parseTree, printParseErrorCode, type Node, type ParseError } from 'jsonc-parser';
import { format as formatSql } from 'sql-formatter';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

export const MAX_TOOL_BYTES = 2_000_000;
export type ToolRequest = { kind: 'json' | 'sql'; input: string; action: 'format' | 'minify' | 'validate'; indent: number; dialect: 'postgresql' | 'mysql' | 'sqlite' | 'transactsql' | 'sql'; keywordCase: 'upper' | 'lower' | 'preserve'; schema?: string };
export type ToolResult = { output: string; valid: boolean; message: string; warnings: string[]; offset?: number; length?: number; tree?: Node };

export function inspectJson(input: string) {
  const errors: ParseError[] = [];
  const tree = parseTree(input, errors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
  if (errors.length || !tree) {
    const error = errors[0];
    const offset = error?.offset ?? 0;
    const before = input.slice(0, offset).split('\n');
    return { tree, error: { offset, length: error?.length ?? 1, message: `${error ? printParseErrorCode(error.error).replace(/([a-z])([A-Z])/g, '$1 $2') : 'Expected JSON'} at line ${before.length}, column ${before.at(-1)!.length + 1}.` }, warnings: [] as string[] };
  }
  const warnings = new Set<string>();
  let nodes = 0;
  const visit = (node: Node, depth: number) => {
    nodes++;
    if (depth > 80) throw new Error('JSON nesting exceeds the 80-level limit.');
    if (node.type === 'object') {
      const keys = new Set<string>();
      for (const prop of node.children ?? []) {
        const key = String(prop.children?.[0]?.value);
        if (keys.has(key)) warnings.add(`Duplicate key: ${JSON.stringify(key)}. Some parsers keep only its last value.`);
        keys.add(key);
      }
    }
    if (node.type === 'number' && (!Number.isFinite(node.value) || !Number.isSafeInteger(node.value) && Number.isInteger(node.value))) warnings.add('Large numbers are preserved exactly in formatted output. Schema validation may round numbers outside JavaScript precision.');
    for (const child of node.children ?? []) visit(child, depth + (node.type === 'property' ? 0 : 1));
  };
  visit(tree, 0);
  // Parent pointers cannot be transferred by JSON and are unnecessary in the viewer.
  const clean = (node: Node): Node => ({ type: node.type, offset: node.offset, length: node.length, ...(node.value !== undefined ? { value: node.value } : {}), ...(node.children ? { children: node.children.map(clean) } : {}) });
  if (nodes > 5000) warnings.add('Tree preview is limited to 5,000 nodes. Use Code view for this document; all values remain in the output.');
  return { tree: nodes <= 5000 ? clean(tree) : undefined, warnings: [...warnings].slice(0, 25) };
}

export function processTool(request: ToolRequest): ToolResult {
  if (new TextEncoder().encode(request.input).length > MAX_TOOL_BYTES) throw new Error('This file exceeds the 2 MB limit. Open a smaller selection.');
  if (!request.input.trim()) return { output: '', valid: false, message: 'Paste your content or open a file to begin.', warnings: [] };
  if (request.kind === 'sql') return { output: formatSql(request.input, { language: request.dialect, tabWidth: request.indent, keywordCase: request.keywordCase, linesBetweenQueries: 2 }), valid: true, message: 'SQL formatted. Query execution and database validation are separate.', warnings: [] };
  const inspected = inspectJson(request.input);
  if (inspected.error) return { output: '', valid: false, message: inspected.error.message, offset: inspected.error.offset, length: inspected.error.length, warnings: [] };
  let output = request.input;
  if (request.action === 'format') output = applyEdits(request.input, formatJson(request.input, undefined, { insertSpaces: true, tabSize: request.indent, eol: '\n' }));
  if (request.action === 'minify') {
    const scanner = createScanner(request.input, true);
    output = '';
    let token = scanner.scan();
    while (token !== 17) { output += request.input.slice(scanner.getTokenOffset(), scanner.getTokenOffset() + scanner.getTokenLength()); token = scanner.scan(); }
  }
  let message = request.action === 'validate' ? 'Valid JSON syntax.' : request.action === 'minify' ? 'JSON minified. Original values preserved.' : 'JSON formatted. Original values preserved.';
  if (request.schema?.trim()) {
    if (request.schema.length > 50_000) throw new Error('Schema exceeds the 50 KB limit.');
    if (inspected.warnings.some(warning => !warning.startsWith('Tree preview'))) throw new Error('Resolve duplicate keys or large-number warnings before schema validation.');
    const schemaCheck = inspectJson(request.schema);
    if (schemaCheck.error || schemaCheck.warnings.length) throw new Error(`Schema: ${schemaCheck.error?.message ?? schemaCheck.warnings[0]}`);
    const ajv = new Ajv({ allErrors: true, strictSchema: true, strictTypes: false, strictTuples: false, strictRequired: false, allowUnionTypes: true, ownProperties: true, validateFormats: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(request.schema));
    if (!validate(JSON.parse(request.input))) return { output, valid: false, message: `Schema mismatch: ${validate.errors?.slice(0, 5).map(e => `${e.instancePath || '/'} ${e.message}`).join('; ')}`, warnings: inspected.warnings, tree: inspected.tree };
    message += ' Matches JSON Schema (draft-07).';
  }
  const tree = request.action === 'validate' ? inspected.tree : inspectJson(output).tree;
  return { output, valid: true, message, warnings: inspected.warnings, tree };
}
