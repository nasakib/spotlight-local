import 'server-only';
import { createSafeActionClient, DEFAULT_SERVER_ERROR_MESSAGE } from 'next-safe-action';
import { z } from 'zod';
import { getAdminAuth } from '@/lib/firebase-server';

/**
 * Standardised error envelope for all safe actions.
 * The client always receives `{ data?, serverError?, validationErrors? }`
 * thanks to next-safe-action; this metadata describes additional
 * context we attach at the action definition.
 */
const actionMetadataSchema = z.object({
  actionName: z.string(),
});

/**
 * Public client — no auth required (e.g. read-only pulse search).
 * Errors are normalised so we never leak internals to the browser.
 */
export const publicAction = createSafeActionClient({
  defineMetadataSchema: () => actionMetadataSchema,
  handleServerError(e, utils) {
    // Log full error server-side, return a generic message to the client.
    console.error(`[safe-action:${utils.metadata?.actionName ?? 'unknown'}]`, e);
    return DEFAULT_SERVER_ERROR_MESSAGE;
  },
});

/**
 * Authenticated client — verifies a Firebase ID token passed via the
 * action input. Inputs that extend this client must include `idToken`.
 */
export const authedAction = publicAction.use(async ({ next, clientInput }) => {
  const parsed = z
    .object({ idToken: z.string().min(10) })
    .safeParse(clientInput);

  if (!parsed.success) {
    throw new Error('Missing authentication token.');
  }

  const auth = await getAdminAuth();
  const decoded = await auth.verifyIdToken(parsed.data.idToken);

  return next({ ctx: { uid: decoded.uid, email: decoded.email ?? null } });
});

