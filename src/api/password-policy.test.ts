import { describe, expect, it } from 'vitest';
import { PasswordSchema } from './password-policy.js';

describe('new password validation', () => {
  it('accepts the boundaries and rejects missing requirements', () => {
    for (const password of ['abcdefg1', 'a1' + 'x'.repeat(126)]) expect(PasswordSchema.safeParse(password).success).toBe(true);
    for (const password of ['', 'short1', 'abcdefgh', '12345678', 'a1' + 'x'.repeat(127)]) expect(PasswordSchema.safeParse(password).success).toBe(false);
  });
});
