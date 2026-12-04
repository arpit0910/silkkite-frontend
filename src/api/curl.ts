export interface ParsedCurlRequest {
  method: string;
  url: string;
  headers: Array<{ key: string; value: string }>;
  bodyRaw: string | null;
  basicAuth?: { username: string; password: string };
}

function tokenizeShellArgs(input: string): string[] {
  const cleaned = input.replace(/\\\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]!;
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < cleaned.length) {
        current += cleaned[i + 1];
        i += 1;
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else if (ch === '\\' && i + 1 < cleaned.length) {
      current += cleaned[i + 1];
      i += 1;
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

export function parseCurlCommand(raw: string): ParsedCurlRequest | null {
  const trimmed = raw.trim();
  if (!/^curl\b/i.test(trimmed)) return null;

  const tokens = tokenizeShellArgs(trimmed);
  let method = '';
  let url = '';
  const headers: Array<{ key: string; value: string }> = [];
  const dataParts: string[] = [];
  let basicAuth: { username: string; password: string } | undefined;

  for (let i = 1; i < tokens.length; i += 1) {
    const tok = tokens[i]!;
    if (tok === '-X' || tok === '--request') {
      method = (tokens[++i] ?? '').toUpperCase();
    } else if (tok === '-H' || tok === '--header') {
      const headerLine = tokens[++i] ?? '';
      const sep = headerLine.indexOf(':');
      if (sep > 0) {
        headers.push({
          key: headerLine.slice(0, sep).trim(),
          value: headerLine.slice(sep + 1).trim(),
        });
      }
    } else if (tok === '-d' || tok === '--data' || tok === '--data-raw' || tok === '--data-binary' || tok === '--data-urlencode') {
      dataParts.push(tokens[++i] ?? '');
    } else if (tok === '-u' || tok === '--user') {
      const pair = tokens[++i] ?? '';
      const sep = pair.indexOf(':');
      basicAuth = sep >= 0 ? { username: pair.slice(0, sep), password: pair.slice(sep + 1) } : { username: pair, password: '' };
    } else if (tok === '--url') {
      url = tokens[++i] ?? '';
    } else if (!tok.startsWith('-') && !url && /^https?:\/\//i.test(tok)) {
      url = tok;
    }
  }

  if (!url) return null;
  const bodyRaw = dataParts.length > 0 ? dataParts.join('&') : null;
  if (!method) {
    method = bodyRaw !== null ? 'POST' : 'GET';
  }
  return { method, url, headers, bodyRaw, basicAuth };
}
