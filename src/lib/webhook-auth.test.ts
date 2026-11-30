import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import { verifyWebhookSignature } from '../../src/lib/webhook-auth';

describe('verifyWebhookSignature', () => {
  const secret = 'my-super-secret-token';
  const payload = JSON.stringify({ event: 'ping', user: 'test' });
  
  it('should return true for a valid signature', () => {
    const validSignature = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    const result = verifyWebhookSignature(payload, validSignature, secret);
    expect(result).toBe(true);
  });

  it('should return false for an invalid signature', () => {
    const invalidSignature = crypto.createHmac('sha256', secret).update('wrong-payload').digest('hex');
    const result = verifyWebhookSignature(payload, invalidSignature, secret);
    expect(result).toBe(false);
  });

  it('should return false if secret is incorrect', () => {
    const validSignature = crypto.createHmac('sha256', 'wrong-secret').update(payload).digest('hex');
    const result = verifyWebhookSignature(payload, validSignature, secret);
    expect(result).toBe(false);
  });

  it('should return false if parameters are missing', () => {
    expect(verifyWebhookSignature('', 'sig', 'sec')).toBe(false);
    expect(verifyWebhookSignature('payload', '', 'sec')).toBe(false);
    expect(verifyWebhookSignature('payload', 'sig', '')).toBe(false);
  });
});

