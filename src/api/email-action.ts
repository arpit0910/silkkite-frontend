export type EmailAction = { kind: 'reset' | 'verify' | 'invite'; token: string };

export function readEmailAction(hash: string): EmailAction | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  for (const kind of ['reset', 'verify', 'invite'] as const) {
    const token = params.get(kind);
    if (token && (kind === 'invite' ? /^pp_inv_[a-f0-9]{24}$/ : /^[A-Za-z0-9_-]{32,256}$/).test(token)) return { kind, token };
  }
  return null;
}
