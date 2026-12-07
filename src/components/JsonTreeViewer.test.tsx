import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { JsonTreeViewer } from './JsonTreeViewer.js';

it('contains deeply nested responses and leaves Raw view available for inspection', () => {
  const root: Record<string, unknown> = {}; let cursor = root;
  for (let index = 0; index < 5000; index++) { const child = {}; cursor.nested = child; cursor = child; }
  const html = renderToStaticMarkup(<JsonTreeViewer data={root} />);
  expect(html).toContain('Nested structure');
  expect(html).toContain('use Raw view to inspect');
});
