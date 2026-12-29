import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const tokens = readFileSync(new URL('../src/ui/tokens.css', import.meta.url), 'utf8');
function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
const pairs = [
  ...['pp-bg', 'pp-surface', 'pp-surface-elevated'].flatMap(surface => [['pp-text', surface], ['pp-text-muted', surface]]),
  ['pp-accent-contrast', 'pp-accent'], ['pp-accent-contrast', 'pp-accent-strong'],
  ['pp-accent', 'pp-bg'], ['pp-accent', 'pp-surface'], ['pp-accent-strong', 'pp-surface'],
  ['pp-text', 'pp-muted'], ['pp-text-muted', 'pp-muted'], ['pp-accent', 'sk-selected'], ['pp-accent-contrast', 'pp-primary'], ['pp-accent-contrast', 'sk-brand-hover'],
  ['sk-btn-secondary-text', 'sk-btn-secondary-bg'], ['sk-btn-secondary-text', 'sk-btn-secondary-hover'], ['pp-danger-contrast', 'pp-danger'],
  ...['success', 'warning', 'danger', 'info'].map(role => [`pp-${role}`, `pp-${role}-bg`]),
  ...['key', 'string', 'number', 'boolean', 'null'].map(role => [`pp-code-${role}`, 'sk-code-surface']),
];
for (const theme of ['light', 'dark']) {
  const start = tokens.indexOf(`[data-theme='${theme}']`);
  assert(start >= 0, `Missing ${theme} theme`);
  const block = tokens.slice(tokens.indexOf('{', start) + 1, tokens.indexOf('}', start));
  const values = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[a-fA-F0-9]{6})/g)].map(match => [match[1], match[2]]));
  for (const surface of ['pp-bg', 'pp-surface', 'pp-surface-elevated']) {
    for (const control of ['pp-control-border', 'pp-focus-ring']) {
      const first = luminance(values[control]), second = luminance(values[surface]);
      const contrast = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
      assert(contrast >= 3, `${theme}: ${control} on ${surface} is ${contrast.toFixed(2)}:1; needs 3:1`);
    }
  }
  for (const [foreground, background] of pairs) {
    const first = luminance(values[foreground]), second = luminance(values[background]);
    const contrast = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    assert(contrast >= 4.5, `${theme}: ${foreground} on ${background} is ${contrast.toFixed(2)}:1; needs 4.5:1`);
  }
}
console.log(`Passed ${pairs.length * 2} theme text contrast checks (minimum 4.5:1) and 12 control checks (minimum 3:1).`);
