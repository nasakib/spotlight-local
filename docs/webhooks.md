# Securing Webhooks in Studio

This guide explains how to secure and verify inbound webhooks (e.g., from Notion, Discord, or other 3rd parties) hitting the Studio repository endpoints.

## The Approach
We use **HMAC-SHA256 signature verification**. This guarantees that the webhook was actually sent by the trusted 3rd party who shares the same secret token, preventing malicious actors from triggering your endpoints.

## 1. Generating a Webhook Secret
First, generate a strong random string.
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 2. Storing the Secret
### Production (Google Secret Manager)
Store the generated secret in Google Cloud Secret Manager as `WEBHOOK_SECRET`. The CI pipeline or your hosting environment will inject it into the app.

### Local Development
Add the secret to your `.env.local` file:
```env
WEBHOOK_SECRET=your_generated_secret_here
```

## 3. Implementing the Verification
Use the `verifyWebhookSignature` function from `src/lib/webhook-auth.ts` in your API route or Firebase Function.

```typescript
import { verifyWebhookSignature } from '../lib/webhook-auth';

export async function POST(request: Request) {
  const payload = await request.text();
  const signature = request.headers.get('x-signature') || '';
  const secret = process.env.WEBHOOK_SECRET || '';

  if (!verifyWebhookSignature(payload, signature, secret)) {
    return new Response('Unauthorized', { status: 401 });
  }

  // Webhook is secure, proceed...
  return new Response('Success', { status: 200 });
}
```
