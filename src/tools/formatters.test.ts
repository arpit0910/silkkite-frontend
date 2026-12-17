import { describe, expect, it } from 'vitest';
import { processTool, type ToolRequest } from './formatters.js';
const request = (input: string, patch: Partial<ToolRequest> = {}): ToolRequest => ({ kind: 'json', input, action: 'format', indent: 2, dialect: 'postgresql', keywordCase: 'upper', ...patch });
describe('private developer formatters', () => {
  it('preserves numeric lexemes, key order and duplicate keys', () => {
    const result = processTool(request('{"z":900719925474099312345,"a":1.2300,"z":1e+300}'));
    expect(result.valid).toBe(true); expect(result.output).toContain('900719925474099312345'); expect(result.output).toContain('1.2300'); expect(result.output).toContain('1e+300'); expect(result.warnings.join(' ')).toContain('Duplicate key');
  });
  it('minifies without changing whitespace inside strings or precision', () => {
    expect(processTool(request('{ "x": "a  b\\n c", "n": 9007199254740993 }', { action:'minify' })).output).toBe('{"x":"a  b\\n c","n":9007199254740993}');
  });
  it.each(['{"a":1,}', '{// comment\n"a":1}', '{"a":}', '', 'true false'])('rejects invalid strict JSON: %s', input => { expect(processTool(request(input)).valid).toBe(false); });
  it('reports a syntax error position', () => { const result = processTool(request('{\n "a": }')); expect(result.offset).toBeGreaterThan(0); expect(result.message).toContain('line 2'); });
  it('validates draft-07 schemas without mutating data', () => {
    const schema = '{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"],"additionalProperties":false}';
    expect(processTool(request('{"id":42}', {schema})).valid).toBe(true);
    expect(processTool(request('{"id":"42"}', {schema})).message).toContain('Schema mismatch');
    expect(processTool(request('{"id":42,"extra":true}', {schema})).valid).toBe(false);
  });
  it('accepts valid draft-07 schemas without redundant property declarations', () => {
    expect(processTool(request('{"id":42}', { schema:'{"type":"object","required":["id"]}' })).valid).toBe(true);
    expect(processTool(request('{"id":null}', { schema:'{"properties":{"id":{"type":["string","null"]}}}' })).valid).toBe(true);
  });
  it('does not fetch remote schema references or accept ambiguous numbers', () => {
    expect(()=>processTool(request('{}', {schema:'{"$ref":"https://example.invalid/schema"}'}))).toThrow();
    expect(()=>processTool(request('{"id":9007199254740993}', {schema:'{"type":"object"}'}))).toThrow('warnings');
  });
  it('bounds input and nesting', () => {
    expect(()=>processTool(request(' '.repeat(2_000_001)))).toThrow('2 MB');
    expect(()=>processTool(request('['.repeat(100)+'0'+']'.repeat(100)))).toThrow('nesting');
  });
  it.each(['postgresql','mysql','sqlite','transactsql'] as const)('formats %s SQL while keeping strings and comments', dialect => {
    const result = processTool(request("select 'Keep Case' as name, id from users where id = 1; -- keep this", { kind:'sql', dialect }));
    expect(result.output).toContain('SELECT'); expect(result.output).toContain("'Keep Case'"); expect(result.output).toContain('-- keep this'); expect(result.output).toContain('\n');
  });
  it('respects keyword case and reports SQL parser errors', () => {
    expect(processTool(request('SELECT id FROM users', {kind:'sql',keywordCase:'lower'})).output).toContain('select');
    expect(()=>processTool(request("select 'unterminated", {kind:'sql'}))).toThrow();
  });
});
