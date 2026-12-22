import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/utils/password.js';

describe('password hashing', () => {
  it('stores salt and key, never the password', async () => {
    const stored = await hashPassword('Welcome@12');
    expect(stored).toMatch(/^[a-f0-9]{32}:[a-f0-9]{128}$/);
    expect(stored).not.toContain('Welcome@12');
  });

  it('uses a fresh salt each time', async () => {
    expect(await hashPassword('Welcome@12')).not.toBe(await hashPassword('Welcome@12'));
  });

  it('verifies the right password and rejects the wrong one', async () => {
    const stored = await hashPassword('Welcome@12');
    await expect(verifyPassword('Welcome@12', stored)).resolves.toBe(true);
    await expect(verifyPassword('welcome@12', stored)).resolves.toBe(false);
    await expect(verifyPassword('Welcome@12', 'garbage')).resolves.toBe(false);
  });
});
