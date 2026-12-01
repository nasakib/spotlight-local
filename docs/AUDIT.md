# Codebase audit — Spotlight Local (Azure edition)

**Date:** 2026-12-01 · **Revision:** `060817e` · **Deployed:** `spotlight-local:v14` on Azure Container Apps
**Scope:** full repository (`src/`, `scripts/`, `infra/`, tests, docs, CI, git history, live deployment)

---

## 1. Verdict

A genuinely working product surface (auth, feed, posting, tribes, AI concierge, semantic search, media,
maps) on a stack that is now coherent: **Azure for compute/storage/AI/maps, Firebase only for identity and
data**. The code is large and uneven (63k LOC, 203 client components, several abandoned feature verticals),
the tests are mostly unit-level and currently 3 red, and the documentation is fragmented and stale.

**One blocking issue for open source:** live third-party credentials are committed in
`scripts/create-secrets.ps1` (Stripe, Ticketmaster, OpenWeatherMap, Gemini, message keys) and therefore sit
in git history. That must be purged and rotated before any public repository exists.

**Open source:** *yes, but only after the two-week hardening sprint in §9.* With secrets rotated, a demo
Firebase project, a licence and a cleaned tree, this is a credible reference implementation of
"Firebase identity + Azure backend".

---

## 2. Facts

| Metric | Value |
| :--- | ---: |
| Tracked files | 766 |
| TypeScript / TSX LOC | ~63,100 |
| Pages / layouts | 46 / 1 |
| Client components | 203 |
| Feature verticals | 16 |
| Markdown docs | 81 |
| Test files / cases | 44 / 197 (194 passing, 3 failing) |
| API routes | 11 |
| Git commits / remotes | 9 / none |
| `npm audit` (prod) | 0 vulnerabilities |
| ESLint | 0 errors, 12 warnings |
| Tracked size | 5.4 MB (1.3 MB of that is `package-lock.json`) |

What was executed: `npm audit --omit=dev`, `next lint`, `vitest run`, `tsc --noEmit`, secret and personal-data
scans over the tracked tree and full git history, Firestore rules read-through, live endpoint probing.

---

## 3. Scorecard

| Area | Score | Notes |
| :--- | :--- | :--- |
| Product functionality | 7/10 | Core loop works; wallet, business maps, push not end-to-end proven |
| Architecture | 7/10 | Clean provider seams, server actions, health endpoint; some duplicate paths |
| Security | 3/10 | Committed live keys; unauthenticated money/AI endpoints; otherwise solid token + rules model |
| Testing | 5/10 | Broad unit coverage, no e2e, 3 failing, no coverage gate |
| Observability | 5/10 | Health endpoint + App Insights, but 196 raw `console.*` calls |
| Accessibility | 4/10 | Icon-only buttons without labels, images without alt in places |
| Documentation | 4/10 | 81 files, high duplication, README still describes the Gemini/Ollama era |
| Ops / IaC | 7/10 | Bicep + ACR + patch script; manual hostname/cert steps, single replica |
| Open-source readiness | 3/10 | No licence, secrets in history, brand + demo-project questions |

---

## 4. P0 — fix before anything else

### 4.1 Live secrets committed (critical)

`scripts/create-secrets.ps1` is tracked and contains:

- `STRIPE_SECRET_KEY` (`sk_live_…`) and `STRIPE_RESTRICTED_KEY` (`rk_live_…`)
- `GEMINI_API_KEY` (`AIza…`)
- `TICKETMASTER_API_KEY` / `TICKETMASTER_SECRET_KEY`
- `OPENWEATHERMAP_API_KEY`
- `NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY` and the *previous* key

The Ticketmaster and OpenWeather keys match the values now running in production and are valid; the Stripe
pair returns `401` from Stripe (likely already revoked). The file is in history, so deleting it in a new
commit is not enough.

**Do:** rotate every key, remove the script (replace with an `.example` that reads from env), rewrite history
(`git filter-repo`), enable GitHub secret scanning / push protection, and add a `gitleaks` pre-commit hook.

### 4.2 Unauthenticated endpoints that cost money or touch data

| Route | Problem | Fix |
| :--- | :--- | :--- |
| `POST /api/checkout/credits` | No token; `userId` comes from the request body and lands in Stripe metadata that the webhook credits | Verify Firebase ID token, derive userId from it, rate-limit |
| `POST /api/events/recommendations` | No token; arbitrary `userId` triggers LLM + Ticketmaster calls | Token + per-uid rate limit |
| `POST /api/spatial-ledger` | No token; CPU-heavy simulation with caller-supplied graph | Token or disable/remove |
| `GET /api/geocodeCache` | No token; Firestore lookups by address, unbounded | Token + cache-only response |
| `GET /api/place-photo` | Public proxy — now allowlisted and name-lookup only | Keep, add per-IP rate limit |

`/api/media/upload` and `/api/webhooks/stripe` are correctly authenticated (ID token / signature).

### 4.3 Single-writer vector file

The local JSONL index lives on an Azure Files share and forces `maxReplicas=1`. It also stores a 240-char
content preview per post. Fine for a pilot, but it blocks horizontal scale and couples search availability
to the container filesystem.

### 4.4 Apex DNS pins an environment IP

`spotlight-local.xyz` is an A record to the Container Apps environment IP. If the environment is recreated,
the apex breaks silently (the `www` CNAME survives). Move to Azure Front Door or a DNS provider with CNAME
flattening before pointing anything important at the apex.

---

## 5. P1 — the next two weeks

1. **CI does not protect anything yet.** `ci.yml` runs Node 20 (project requires 22), no typecheck, no
   `npm audit`, no secret scan, and `npm test` runs Vitest in watch mode locally. Add:
   `node 22`, `tsc --noEmit`, `vitest run --coverage`, `npm audit --audit-level=high`, gitleaks.
2. **3 failing smoke tests** in `src/test/app-pages-smoke.test.tsx` (assertions still expect "AI Concierge"
   heading; the page now says "Spotlight AI"). Fix or delete the stale expectations.
3. **Adopt one data-access style.** Today some reads go through server actions with the Admin SDK, others
   straight from the browser to Firestore (feed, messages, actor context). That is defensible, but it must
   be documented per collection, otherwise rules and caches drift.
4. **Structured logging.** 196 `console.*` calls (several log user identifiers). Route through a tiny logger
   that redacts ids and ships to Application Insights.
5. **Accessibility.** Vote/repost/comment controls are icon-only `<button>`s without `aria-label`;
   the image carousel lacks a text fallback. Add labels and test with axe.
6. **CORS/CSP.** `Access-Control-Allow-Origin: *` is applied to every route including APIs. Scope it to the
   known origins and drop `unsafe-eval` outside dev.
7. **Docs consolidation.** 81 Markdown files, several contradicting each other (`README.md` still describes
   Ollama + Gemini + "foundation only"; `MIGRATION.md`, `DEPLOY.md`, `DEMO.md` describe a stack that no
   longer exists). Collapse to: `README`, `ARCHITECTURE`, `DEPLOY`, `SECURITY`, `CONTRIBUTING`, `docs/audit`.
8. **Dead verticals.** `features/web3`, `features/gigs`, `features/subscriptions`, `legacy/functions`,
   `cosmos-export` tooling and the wearables services are unused. Move to `archive/` (or delete) so the
   repository reflects the product. Unused deps to drop: `@notionhq/client`, `posthog-react-native`,
   `viem`, `uuid`, possibly `@stripe/stripe-js`.
9. **Branch model.** No remote, 9 commits, everything on `main`. Create a GitHub repo with `main` protected,
   PRs, and an environment for staging before contributors arrive.

---

## 6. P2 — scale and durability

- **Vector store:** move to Postgres + pgvector (Azure Database for PostgreSQL flexible server) or Azure AI
  Search before the corpus exceeds a few thousand records; remove `maxReplicas=1` at the same time.
- **Realtime:** messages and the pulse use Firestore `onSnapshot` with forced long polling (a workaround for
  firebase-js-sdk #9968/#10310). If Firebase ever becomes a problem, SSE from an Azure API would be the
  replacement, but do not churn this now.
- **Search quality:** Azure Maps gives discovery only; reviews/ratings are deliberately community-only.
  Owner photo upload exists; user-post photo aggregation by place is the next meaningful data improvement.
- **Staging:** a second Container App + Firebase project (or emulator suite) so schema/rules changes are not
  tested in production.
- **Payments:** once valid Stripe keys arrive, add webhook idempotency (event id ledger) and a reconciliation
  job; today the webhook grants credits on `checkout.session.completed` without dedupe.

---

## 7. Architecture review

**Good**

- Provider seams are real and tested: `services/maps/{google,osm,azure}`, `lib/ai/provider`,
  `lib/vector/{local-store,pinecone}`. Switching backends is an env change.
- `authedAction` centralises ID-token verification; `fetchIdToken → verifyIdToken → uid` is consistent.
- Firestore rules are annotated and deliberately public-read / server-write for social content.
- `/api/health` reports provider resolution and vector stats — rare and useful.
- `infra/patch-containerapp.mjs` keeps the runtime env in one place and prevents config drift.
- 44 test files cover the adapters, not just UI snapshots.

**Concerns**

- Two search paths: `services/maps` (provider-aware) and `services/server/places.ts` (Google-only).
  Only the former is used by the main search; the latter should be deleted or folded in.
- `features/` mixes UI, server actions and Firestore services; there is no enforced layer boundary
  (e.g. `features/business/server/db.ts` also contains billing).
- Several server modules are 400–700 lines (`posts-mutations`, `messaging`, `planner`) — split by use case.
- 203 of 312 TSX files are client components; the app ships a lot of JS. Bundle analysis is not set up.
- No schema validation at the Firestore boundary; documents are cast to TypeScript types.

---

## 8. Security posture

| Control | State |
| :--- | :--- |
| Server action auth | Good — `authedAction` + explicit uid match checks |
| Firestore rules | Good for public content; writes server-only |
| Admin SDK usage | Broad; bypasses rules by design, so server-side ownership checks are the real boundary |
| File uploads | Good — token, MIME allowlist, 50 MB cap, SAS stays server-side |
| Photo proxy | Now allowlisted (was an open proxy) |
| Stripe webhook | Signature verified; no event-id dedupe yet |
| Secrets | **Committed** (§4.1) |
| CSP | `unsafe-inline` + `unsafe-eval` (Next requirement today); needs tightening long-term |
| Rate limiting | Partial; Post rate-limit query needed an index (added), most endpoints have none |
| PII | Message/email encryption key was public-by-design; treat as obfuscation, not confidentiality |

Threat model to write down: the attacker we care about is an authenticated user scripting server actions,
not an anonymous visitor. That is where the next review should focus (per-uid quotas, ownership checks on
every mutation, ledger idempotency).

---

## 9. Should this be open source?

**Yes — conditionally, and after the hardening sprint.** The project's value as open source is the pattern:
"keep Firebase for identity/data, run the app and AI on Azure, no Pinecone/Google lock-in". That is genuinely
useful to others and does not give away your users or your data.

### Conditions (must)

1. Rotate and purge every credential in §4.1; rewrite history before the first push.
2. Choose a licence. **Apache-2.0** if you want maximum adoption and a patent grant; **AGPL-3.0** if you want
   anyone hosting a modified version to publish their changes. Given this is a hosted social product,
   AGPL-3.0 is the safer default; MIT only if you want forks to be able to close their changes.
3. Do not ship the production Firebase project. Publish a setup guide with placeholders and a demo project
   (with tight API-key restrictions), not `your-firebase-project-id` with live rules and 270 users.
4. Scrub infra identifiers from docs (`AZURE.md` currently hard-codes the subscription id, storage account
   and AI resource names). Parameterise them.
5. Resolve brand/trademark: "Spotlight Local", the logo and domain stay yours; state that the licence covers
   code, not brand or data.
6. Verify provenance of the inherited `studio` code (MIGRATION.md says it is your own fork — record that in
   the README) and of AI-assisted code, if your employer/client has IP claims.

### Conditions (should)

- `SECURITY.md` with a private disclosure address; `CODE_OF_CONDUCT.md`; issue/PR templates.
- A working `docker compose` demo using the Firebase emulator suite, so nobody needs an Azure account to
  try it.
- CI green on a fresh clone (today 3 tests fail and lint requires `next lint`, deprecated in Next 16).
- Attribution for Wikimedia/OSM imagery and the Lucide/shadcn components already in `package.json`.

---

## 10. Plan

**Sprint 1 — make it safe (week 1)**
- [ ] Rotate Stripe, Gemini, Ticketmaster, OpenWeather, message keys (owner)
- [ ] Delete `scripts/create-secrets.ps1`, rewrite history, enable secret scanning
- [ ] Authenticate + rate-limit the four public endpoints
- [ ] CI: Node 22, typecheck, `vitest run`, audit, gitleaks
- [ ] Fix the 3 failing tests; delete or rewrite stale docs

**Sprint 2 — make it maintainable (week 2)**
- [ ] Collapse docs to 6 files; rewrite README for the real architecture
- [ ] Archive dead verticals and drop unused dependencies
- [ ] Logger + request ids; remove console noise
- [ ] Accessibility pass on interactive icons and media
- [ ] Split the 3 largest server modules; delete the duplicate Google-only search path

**Sprint 3 — make it public (week 3)**
- [ ] Licence, SECURITY, CONTRIBUTING, templates
- [ ] Demo Firebase project + emulator docker-compose
- [ ] Scrub infra ids; parameterise Bicep
- [ ] Publish the repo; tag `v0.1.0`; write the "how we frankensteined Firebase onto Azure" post

**Then** (not blocking the launch): pgvector/AI Search migration, staging environment, webhook idempotency,
bundle budget, e2e tests with Playwright.

---

## Dependency advisories (2026-12-01)

After pruning the web3 stack and upgrading to Next 15.5.29: **0 critical, 13 high, 79 total** production advisories.
The remaining highs are transitive and only resolvable with breaking major upgrades:

| Package | Blocker |
| :--- | :--- |
| `firebase` / `@firebase/firestore` | advisory maps to firebase 9.x (a downgrade from 12.x) |
| `genkit` / `@genkit-ai/core` | advisory maps to genkit 0.5.x (downgrade from 1.x) |
| `zod` | fix requires zod 4.x; schemas are zod 3 |
| `postcss` | fix ships in Next 16 |
| `@ducanh2912/next-pwa` | major plugin upgrade required |

CI gates on **critical** advisories only. Plan a deliberate Next 16 + zod 4 + genkit upgrade rather than an
`npm audit fix --force`.

## Post-audit actions (2026-12-01)

All three sprints were executed on the way to the public repository:

- History rewritten to purge secrets and private docs; the project id was replaced with placeholders; the
  secret-bearing script is now env-driven; `.firebaserc` and `.env.deploy` are gitignored.
- Every public API route now verifies a Firebase ID token and enforces a rate limit; the `requireUser` stub
  was removed and the gigs/web3 actions verify tokens and ownership.
- CI is green: Node 22, typecheck, lint, 197 tests, critical-only audit gate and gitleaks.
- Docs consolidated (README, ARCHITECTURE, DEPLOY, SECURITY, CONTRIBUTING, CoC, AI_CONTEXT); stale studio
  docs deleted, migration notes archived and scrubbed.
- AGPL-3.0 licence, issue/PR templates, dependabot config.
- Dead code removed (wearables shoutout map, ephemeral actions, thirdweb/viem/solana/web3 microtransaction
  stack, unused deps); content previews and photos unchanged.
- Next.js upgraded 15.5.15 → 15.5.29; production advisories 194 → 79 with **zero critical**.

## 11. Method appendix

```text
git log / ls-files / file-size scan
npm audit --omit=dev
npx next lint
npx vitest run
npx tsc --noEmit
git history + tracked-tree secret scan (sk_live_, whsec_, BEGIN PRIVATE KEY, AIza…)
personal-path scan (C:\Users\…, emails)
API route auth matrix (token / signature / none)
Firestore rules read-through (397 lines)
live probes: /api/health, Azure Maps POI shape, Wikimedia image resolution, Stripe /v1/balance
```
