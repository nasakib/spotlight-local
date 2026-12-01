# Security policy

## Reporting a vulnerability

Please use GitHub's **private vulnerability reporting** (Security → Report a vulnerability) rather than a
public issue. If that is unavailable, email the maintainer listed on the repository profile. Include a
reproduction, affected version/commit, and impact. We aim to acknowledge within 3 business days.

## Supported versions

Only `main` is supported. Deployments are expected to track it.

## Secrets

- Never commit credentials. `.env.local`, `.env.deploy` and `.firebaserc` are gitignored; the tracked
  `*.example` files contain placeholders only.
- CI runs `gitleaks` on every pull request. If a secret reaches a commit, rotate it first, then rewrite
  history — deleting the file in a new commit is not enough.
- Runtime secrets live in Container App secrets and are referenced by name (`secretRef`), never in
  `Dockerfile` or `infra/patch-containerapp.mjs` literals.

## Threat model

The primary adversary is an **authenticated user scripting the app**, not an anonymous visitor.

| Control | Where |
| :--- | :--- |
| Server actions verify Firebase ID tokens and bind the uid | `src/lib/authed-action.ts`, `src/lib/server-auth.ts` |
| Business actors are checked against ownership | `src/lib/actor-auth.ts` |
| API routes require a token and are rate-limited | `src/lib/http/api-guard.ts`, `rate-limit.ts` |
| Checkout derives the payer from the token, not the body | `src/app/api/checkout/credits/route.ts` |
| Stripe webhooks require a signature in production | `src/app/api/webhooks/stripe/route.ts` |
| Uploads are token-gated, MIME/size limited, SAS stays server-side | `src/app/api/media/upload/route.ts` |
| Photo proxy is host-allowlisted | `src/app/api/place-photo/route.ts` |
| Firestore rules: public reads for feed content, no client writes | `firestore.rules` |

## Known limitations

- The rate limiter is in-memory and per replica. The app currently runs one replica; move the store to
  Redis/Azure Cache before scaling out.
- Message "encryption" uses a key that is also exposed to the client (`NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY`).
  Treat it as obfuscation, not confidentiality.
- Firestore rules and Admin SDK bypass: any new server action must re-check ownership; the database will
  not do it for you.
- The vector index stores short content previews for search results.
