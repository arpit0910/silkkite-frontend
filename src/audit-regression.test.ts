import { expect, it } from 'vitest';
import { beautifyJson } from './components/RequestEditor.js';
import { formatResponseBody } from './components/ResponseInspector.js';
import { extractJsonPathText } from './tools/json-text.js';
it('request body Beautify preserves large JSON identifiers', () => {
  const input = '{"id":9007199254740993}';
  const output = beautifyJson(input);
  expect(output).toContain('9007199254740993');
});
it('request body Beautify does not silently discard duplicate fields', () => {
  const output = beautifyJson('{"role":"reader","role":"editor"}');
  expect(output.match(/"role"/g)).toHaveLength(2);
});
it('pretty response text preserves large identifiers and repeated fields', () => {
  const formatted = formatResponseBody('{"id":9007199254740993,"x":1,"x":2}', 'application/json', 'pretty');
  expect(formatted.text).toContain('9007199254740993'); expect(formatted.text.match(/"x"/g)).toHaveLength(2);
});
it('promotes exact JSON text and rejects ambiguous duplicate or inherited field paths', () => {
  expect(extractJsonPathText('{"id":9007199254740993}', 'id')).toEqual({ found: true, value: '9007199254740993' });
  expect(extractJsonPathText('{"data":[{"id":0.10000000000000001}]}', 'data[0].id').value).toBe('0.10000000000000001');
  expect(extractJsonPathText('{"id":1,"id":2}', 'id').found).toBe(false);
  expect(extractJsonPathText('{}', 'toString').found).toBe(false);
  expect(extractJsonPathText('{"name":"line\\ntext"}', 'name', true).value).toBe('"line\\ntext"');
});
