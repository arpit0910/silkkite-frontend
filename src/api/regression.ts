export function buildRegressionScript(input: { name: string; status: number; path?: string; expected?: string }): string {
  if (!input.name.trim()) throw new Error('Give the regression test a name.');
  if (!Number.isInteger(input.status) || input.status < 100 || input.status > 599) throw new Error('Expected HTTP status must be between 100 and 599.');
  const lines = [`pm.test(${JSON.stringify(input.name.trim())}, function () {`, `  pm.response.to.have.status(${input.status});`];
  if (input.path?.trim()) {
    const keys = input.path.trim().split('.');
    if (keys.some((key) => !key || ['__proto__', 'constructor', 'prototype'].includes(key))) throw new Error('Use a dot-separated JSON field path, such as data.status.');
    let expected: unknown = input.expected ?? '';
    try { expected = JSON.parse(input.expected ?? ''); } catch { /* Unquoted input is a literal string. */ }
    lines.push('  let value = pm.response.json();', `  for (const key of ${JSON.stringify(keys)}) {`, '    pm.expect(value !== null && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, key)).to.be.true;', '    value = value[key];', '  }', `  pm.expect(value).to.deep.equal(JSON.parse(${JSON.stringify(JSON.stringify(expected))}));`);
  }
  lines.push('});');
  return lines.join('\n');
}
