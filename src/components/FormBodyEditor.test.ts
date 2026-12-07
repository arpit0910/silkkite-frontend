import { expect, it } from 'vitest';
import { updateFormBodyText } from './FormBodyEditor.js';
import type { MultipartField } from '../contracts/index.js';

it('bulk edits ordered duplicate text fields without losing files or descriptions', () => {
  const file: MultipartField = { id: 'file', fieldType: 'file', key: 'upload', fileName: 'report.txt', contentBase64: 'aGk=', mimeType: 'text/plain', enabled: true };
  const entries: MultipartField[] = [
    { id: 'removed', fieldType: 'text', key: 'old', value: 'gone', enabled: true, description: 'Do not transfer' },
    file,
    { id: 'tag1', fieldType: 'text', key: 'tag', value: 'first', enabled: true, description: 'First tag' },
    { id: 'tag2', fieldType: 'text', key: 'tag', value: 'second', enabled: true, contentType: 'text/plain' },
  ];
  const result = updateFormBodyText(entries, 'tag: café & tea\n// tag: https://example.test:8443/a\nempty:\nnew: value');
  expect(result[1]).toBe(file);
  const text = result.filter(entry => entry.fieldType === 'text');
  expect(text.map(entry => [entry.key, entry.value, entry.enabled])).toEqual([
    ['tag', 'café & tea', true], ['tag', 'https://example.test:8443/a', false], ['empty', '', true], ['new', 'value', true],
  ]);
  expect(text[0]).toMatchObject({ id: 'tag1', description: 'First tag' });
  expect(text[1]).toMatchObject({ id: 'tag2', contentType: 'text/plain' });
  expect(text[2]?.description).toBeUndefined();
  expect(new Set(result.map(entry => entry.id)).size).toBe(result.length);
  expect(updateFormBodyText(result, '')).toEqual([file]);
  expect(entries[0]?.key).toBe('old');
});
