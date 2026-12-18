import { applyEdits, format, parseTree, type Node, type ParseError } from 'jsonc-parser';

function strictTree(text: string): Node {
  const errors: ParseError[] = [];
  const tree = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
  if (!tree || errors.length) throw new SyntaxError('Enter valid JSON before formatting.');
  return tree;
}

export function formatJsonText(text: string): string {
  strictTree(text);
  return applyEdits(text, format(text, undefined, { insertSpaces: true, tabSize: 2, eol: '\n' })).trim();
}

export function extractJsonPathText(text: string, path: string, raw = false): { found: boolean; value: string | undefined } {
  try {
    let node: Node | undefined = strictTree(text);
    for (const part of path.replace(/\[(\d+)\]/g, '.$1').split('.').map(value => value.trim()).filter(Boolean)) {
      if (node?.type === 'array' && /^\d+$/.test(part)) node = node.children?.[Number(part)];
      else if (node?.type === 'object') {
        const matches: Node[] = (node.children ?? []).filter(property => property.children?.[0]?.value === part);
        node = matches.length === 1 ? matches[0]?.children?.[1] : undefined;
      } else node = undefined;
      if (!node) return { found: false, value: undefined };
    }
    return node ? { found: true, value: node.type === 'string' && !raw ? String(node.value) : text.slice(node.offset, node.offset + node.length) } : { found: false, value: undefined };
  } catch { return { found: false, value: undefined }; }
}
