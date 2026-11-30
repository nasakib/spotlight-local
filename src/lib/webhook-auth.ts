import crypto from 'crypto';

/**
 * Verifies the HMAC-SHA256 signature of an incoming webhook.
 * 
 * @param payload The raw string body of the incoming request
 * @param signature The hex signature provided in the request headers
 * @param secret The pre-shared secret string
 * @returns boolean True if signature is valid, false otherwise
 */
export function verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
  if (!signature || !payload || !secret) {
    return false;
  }

  try {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
      
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  } catch (err) {
    console.error('Error verifying webhook signature:', err);
    return false;
  }
}

