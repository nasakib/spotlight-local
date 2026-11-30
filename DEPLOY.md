# Deploying Spotlight Local

The demo edition is designed to run on hardware you already own, behind a free tunnel, with a free Firebase
project. Three options, cheapest first.

---

## Option A - this machine + Cloudflare Tunnel (recommended, $0)

```powershell
# 1. build and run locally
npm ci
npm run build
$env:PORT=3000; npm start

# 2. expose it (new terminal)
winget install Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:3000
```

Cloudflare prints a public `https://<random>.trycloudflare.com` URL that works on phones. For a stable
hostname, create a named tunnel and point a domain at it (free plan is enough).

**Keep it alive:** run the app as a Windows service (NSSM) or a scheduled task at logon, and the tunnel the
same way. `DEPLOY.md` intentionally does not ship a service wrapper; use the same Task Scheduler pattern as
the ClothOS cluster scripts.

---

## Option B - small VPS (~$5/month)

Any 2 GB Linux VPS. Docker path:

```bash
git clone <your repo> spotlight-local && cd spotlight-local
cp .env.demo.example .env.demo      # fill Firebase + secrets
docker compose -f docker-compose.demo.yml up -d --build
```

Put Caddy or nginx in front for TLS, or use Cloudflare Tunnel from the VPS as well.

---

## Option C - Vercel

Works, but note two things:

1. Vercel's **Hobby plan forbids commercial use**. Spotlight Local is a commercial product; use Pro ($20/mo).
2. The local vector store writes to disk. On Vercel the filesystem is ephemeral, so `VECTOR_BACKEND=local`
   will not persist. Either use Pinecone there, or move the store to a database.

---

## Environment

| Variable | Required | Notes |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_FIREBASE_*` | yes | inlined at **build** time |
| `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_BASE64` | yes (server) | never commit |
| `AI_PROVIDER` + `OLLAMA_*` | yes for local AI | `vertex`/`openrouter` also supported |
| `VECTOR_BACKEND` + `LOCAL_VECTOR_PATH` | yes | mount a persistent volume at `/app/data` |
| `MAPS_PROVIDER` / `NEXT_PUBLIC_MAP_PROVIDER` | yes | `osm` (free) or `google` |
| `NEXT_PUBLIC_URL` | yes | public origin, used for absolute links |
| `NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY` | yes | generate your own: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| Stripe keys | optional | test mode for demos |
| `OPENWEATHERMAP_API_KEY` | optional | weather-aware UI degrades gracefully |

`NEXT_PUBLIC_*` values are baked into the client bundle at build time. If you change them, rebuild.

---

## Security checklist before the first public URL

- [ ] Rotate every key that ever lived in `studio` (Stripe live key, Gemini key, Firebase service account).
- [ ] `sa.json`, `service.json` and `scripts/create-secrets.ps1` are **not** in this repo (they are not).
- [ ] `.env*` is ignored; only `.env.demo.example` is committed.
- [ ] Firestore and Storage rules deployed from this repo.
- [ ] Firebase web API key restricted to your domains and the APIs you use.
- [ ] Stripe key is a **test** key until you are ready to take money.
- [ ] `/api/health` does not leak secrets (it reports provider names only).

---

## What was intentionally removed

| Removed | Why |
| :--- | :--- |
| Firebase App Hosting | requires Blaze + always-on Cloud Run; `apphosting.yaml` deleted |
| `functions/` deploy path | moved to `legacy/functions`, no longer referenced by `firebase.json` |
| Functions/Hosting/Extensions blocks | removed from `firebase.json` so `firebase deploy` cannot create billable backends |
| Cloud SQL / Data Connect | unused scaffolding; the app never imported the generated client |
| Cloud Functions from the deploy path | push/moderation triggers are not needed for a demo |
| Committed secrets in `apphosting.yaml` | replaced with secret references |
| Pinecone as a hard dependency | local store by default |
