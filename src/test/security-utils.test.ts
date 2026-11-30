import { describe, expect, it } from 'vitest';
import { evaluatePasswordPolicy, isPasswordPolicySatisfied } from '@/shared/utils/password-security';
import { decryptMessageContent, encryptMessageContent, isEncryptedContent } from '@/shared/utils/message-crypto';


describe('Security Utilities', () => {
  it('evaluates password policy criteria and satisfaction', () => {
    const weak = evaluatePasswordPolicy('password');
    expect(weak.score).toBeLessThan(5);
    expect(isPasswordPolicySatisfied('password')).toBe(false);

    const strong = evaluatePasswordPolicy('S7rong!Password2026');
    expect(strong.criteria.minLength).toBe(true);
    expect(strong.criteria.uppercase).toBe(true);
    expect(strong.criteria.lowercase).toBe(true);
    expect(strong.criteria.number).toBe(true);
    expect(strong.criteria.special).toBe(true);
    expect(strong.criteria.noSpaces).toBe(true);
    expect(isPasswordPolicySatisfied('S7rong!Password2026')).toBe(true);
  });

  it('encrypts and decrypts message content roundtrip', async () => {
    process.env.MESSAGE_CONTENT_ENCRYPTION_KEY = 'test-message-key-material';

    const plain = 'This is a secure message.';
    const encrypted = await encryptMessageContent(plain);
    expect(isEncryptedContent(encrypted)).toBe(true);

    const decrypted = await decryptMessageContent(encrypted);
    expect(decrypted).toBe(plain);
  });

});

