# Running the demo

Target: a working Spotlight Local on your machine in under 30 minutes, with **zero paid APIs**.

---

## 1. Prerequisites

| Tool | Why | Check |
| :--- | :--- | :--- |
| Node.js 22+ | app runtime | `node --version` |
| Ollama | local chat + embeddings | `ollama --version` |
| A Firebase project (Spark) | auth, database, storage | free, no card required |
| Java 17+ *(optional)* | only for the Firestore emulator | `java -version` |

### Pull the models

```powershell
ollama pull qwen2.5:7b     # chat  (~4.7 GB)
ollama pull nomic-embed-text        # embeddings, 768 dims (~275 MB)
```

`nomic-embed-text` is important: it returns exactly **768 dimensions**, which matches the vector index and
the original Pinecone index. Any other embedding model will fail the dimension check with a clear error.

---

## 2. Firebase: free project or emulators

### Option A - free Spark project (simplest, works for deployment too)

1. Create a project at <https://console.firebase.google.com> (no billing account needed).
2. Enable **Authentication > Email/Password**, create **Firestore** and **Storage** in production mode.
3. Project settings > Your apps > Web app: copy the config into `.env.local`.
4. Deploy the rules: `npx firebase deploy --only firestore:rules,storage:rules`.
5. For server-side admin (Server Actions, admin SDK), use **Application Default Credentials**:
   ```powershell
   gcloud auth application-default login
   ```
   That opens a browser once and stores a refreshable user credential outside the repo - no key file to leak.
   The app falls back to `applicationDefault()` when no service-account JSON is configured.

   If your organisation allows service-account keys, the alternative is
   `Project settings > Service accounts > Generate new private key`, saved **outside** this repository and
   referenced with `GOOGLE_APPLICATION_CREDENTIALS`. Do not reuse the old `sa.json` - that key is revoked.

Spark limits (1 GiB storage, 50k reads / 20k writes per day) are far above demo needs.

### Option B - fully offline with emulators

No Google project and no credentials: Auth, Firestore and Storage run locally. This needs Java for the
Firestore emulator; a portable JRE 21 is already installed at
`%USERPROFILE%\.spotlight\jre` (no system-wide install, no admin rights).

```powershell
.\scripts\demo-emulator.ps1
```

The script finds the portable JRE, sets `JAVA_HOME`, starts auth/firestore/storage, waits for the ports,
and launches the app with `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`. Emulator UI: <http://127.0.0.1:4000>.

Verified end to end: Firestore write/read and Auth user create/delete both pass
(`scripts/emulator-smoke.cjs`).

Manual equivalent:

```powershell
$env:JAVA_HOME="$env:USERPROFILE\.spotlight\jre\jdk-21.0.13.1+2-jre"
firebase emulators:start --only auth,firestore,storage --project your-firebase-project-id
$env:NEXT_PUBLIC_USE_FIREBASE_EMULATORS="true"; npm run dev
```

---

## 3. Start

```powershell
cp .env.demo.example .env.local      # then fill the Firebase values
npm install
npm run demo
```

`npm run demo` runs a preflight (Ollama reachable, models present, vector path writable, Firebase configured,
maps provider) and refuses to start if something blocking is missing. Use `npm run dev` to skip it.

Open <http://localhost:3000> and <http://localhost:3000/api/health>.

The health payload tells you exactly which providers resolved:

```json
{
  "status": "ok",
  "providers": { "chat": "ollama", "embeddings": "ollama", "vector": "local", "maps": "osm" },
  "vector": { "totalVectors": 0, "dimensions": 768 },
  "warnings": []
}
```

---

## 4. A 5-minute demo script

1. **Sign up** (Auth emulator or your project).
2. **Create a shoutout** on the map. In OSM mode the map is an embedded map; the compose box still works.
3. **Ask Spotlight AI** for a coffee shop nearby. Watch the server call Ollama and return a place with a
   generated description (OSM has no reviews, so the description comes from OSM tags + the model).
4. **Search your own post** (vector search). The post is embedded with `nomic-embed-text` and stored in
   `data/vector/vectors.jsonl`; the query embeds and cosine-ranks locally.
5. **Show the health endpoint** - one request proves nothing is calling a paid API.

To see the local index grow:

```powershell
(Get-Content .\data\vector\vectors.jsonl | Measure-Object -Line).Lines
```

---

## Limitations

| Area | What is missing | Workaround |
| :--- | :--- | :--- |
| Places | No reviews, ratings, photos, open-now from OSM | Google mode (`MAPS_PROVIDER=google` + key) restores them |
| Map UI | OSM mode is an iframe: no custom markers, no ads carousel | Accept for demo, or use Google mode |
| Notifications | Cloud Functions not deployed: no push, no moderation triggers | Run the app; background jobs are inert |
| Post vectorisation | Now runs **inline** after publish (adds ~1s with local embeddings); failures are non-fatal | Nothing to do; watch the server log for `[vector]` warnings |
| Auth | Phone auth needs Blaze; email/Google work on Spark | Use email/password for the demo |
| Email verification / FCM | Needs Functions | Out of scope for demo |

## Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `Ollama unreachable` | `ollama serve`; confirm `curl http://127.0.0.1:11434/api/tags` |
| `model not pulled` | `ollama pull qwen2.5:7b` / `nomic-embed-text` |
| Embedding dimension error | You swapped the embedding model; use `nomic-embed-text` or change `LOCAL_VECTOR_DIMENSIONS` and re-index |
| Firebase "not configured" screen | `.env.local` missing `NEXT_PUBLIC_FIREBASE_*` |
| Firestore emulator exits | Java missing; install a JRE or use a real Spark project |
| Map blank in OSM mode | The iframe is blocked by a browser extension; check the CSP header in `next.config.js` |
