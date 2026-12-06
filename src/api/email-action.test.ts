import { describe, expect, it } from 'vitest';
import { readEmailAction } from './email-action.js';

describe('account email links', () => {
  it('recognizes reset and verification fragments without putting tokens in query strings', () => {
    const token = 'a'.repeat(43);
    expect(readEmailAction(`#reset=${token}`)).toEqual({ kind: 'reset', token });
    expect(readEmailAction(`#verify=${token}`)).toEqual({ kind: 'verify', token });
    const invite = 'pp_inv_' + 'a'.repeat(24);
    expect(readEmailAction(`#invite=${invite}`)).toEqual({ kind: 'invite', token: invite });
    expect(readEmailAction('#invite=pp_inv_short')).toBeNull();
  });
  it('ignores unrelated fragments and malformed tokens', () => {
    for (const hash of ['', '#features', '#reset=short', '#verify=<script>', '#verify=' + 'a'.repeat(257)]) {
      expect(readEmailAction(hash)).toBeNull();
    }
  });
});
