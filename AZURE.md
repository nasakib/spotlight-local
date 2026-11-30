# Azure edition

This is the **Azure-deployable build** of Spotlight Local. It is a separate repository; the local-first
edition in `../spotlight-local` is untouched.

> **Status: Phase 1 of 2.** The Azure infrastructure, deployment pipeline and the Azure-native service
> adapters are in place and tested. The identity and data layers are still Firebase-shaped and must be
> ported before the app can authenticate or store data without a Google project. See "What remains" below.

---

## What is done

| Piece | State | Evidence |
| :--- | :--- | :--- |
| Azure Maps place search | **Working**, behind `MAPS_PROVIDER=azure` | 4 unit tests |
| Azure OpenAI embeddings | **Working**, behind `EMBEDDINGS_PROVIDER=azure` | 5 unit tests |
| Azure Blob adapter | **Working** (server-side), SAS-based, no SDK | 5 unit tests |
| Firestore → Cosmos converter | **Working** | 3 unit tests |
| Bicep foundation | Written (Container Apps, ACR, Cosmos free tier, Blob, Key Vault, SignalR, DNS, Log Analytics) | **not compiled** — no `az`/`bicep` on the authoring machine |
| GitHub Actions pipeline | Written (OIDC → ACR → Container Apps) | not run |
| Health diagnostics | Reports Azure maps/blob/OpenAI state | `/api/health` |

Total: **17 Azure-specific tests passing**, plus the existing 7 from the local edition.

## What remains (Phase 2)

| Workstream | Why | Effort |
| :--- | :--- | ---: |
| Data access layer | the browser talks straight to Firestore; Cosmos needs an API | 2–3 wks |
| Realtime | replace `onSnapshot` with SignalR/SSE | 1–2 wks |
| Auth | Entra External ID + lazy migration of 270 password hashes | 1–2 wks |
| Blob wiring | the upload UI still calls the Firebase Storage SDK | 3–5 days |
| Persistent vector volume | Container Apps filesystem is ephemeral; mount Azure Files or move to AI Search | 2 days |

Until Phase 2 lands, the container needs `NEXT_PUBLIC_FIREBASE_*` to sign users in — which is exactly the
dependency this edition exists to remove.

---

## Deploy

```bash
az login
az group create -n sl-prod -l eastus2

# 1. registry + image (no local Docker needed)
az acr create -g sl-prod -n slacr<unique> --sku Basic --admin-enabled true
az acr build -r slacr<unique> -t spotlight-local:latest -f Dockerfile .

# 2. foundation
az deployment group create -g sl-prod -f infra/main.bicep \
  -p image=<acr>.azurecr.io/spotlight-local:latest \
     acrLoginServer=<acr>.azurecr.io \
     acrUsername=$(az acr credential show -n <acr> --query username -o tsv) \
     acrPassword=$(az acr credential show -n <acr> --query 'passwords[0].value' -o tsv)

# 3. smoke test
az containerapp show -g sl-prod -n sl-app --query properties.latestRevisionFqdn -o tsv
curl https://<fqdn>/api/health
```

Validate the template first: `az bicep build --file infra/main.bicep`.

## Environment

See `.env.azure.example`. The important switches:

| Variable | Effect |
| :--- | :--- |
| `MAPS_PROVIDER=azure` | use Azure Maps instead of Google/OSM |
| `EMBEDDINGS_PROVIDER=azure` | embed with Azure OpenAI at 768 dims |
| `AZURE_BLOB_CONTAINER_SAS_URL` | Blob upload/delete target |
| `VECTOR_BACKEND=local` | vectors in a JSONL file (mount a volume) |
| `AI_PROVIDER` | chat model; `ollama` today, `azure` once wired |

## Domain: spotlight-local.info

**The domain is on `clientHold` at Squarespace and currently does not resolve.** Fix that before any DNS
work (see `_PORTFOLIO/AZURE_MIGRATION_PLAN.md` §3).

Then, with the zone in place:

```bash
# nameservers to set at Squarespace
az network dns zone show -g sl-prod -n spotlight-local.info --query nameServers -o tsv

# bind the app hostname + managed certificate
az containerapp hostname add -g sl-prod -n sl-app --hostname spotlight-local.info
az containerapp hostname bind -g sl-prod -n sl-app \
  --hostname spotlight-local.info --environment sl-env --validation-method CNAME
```

Container Apps issues a managed certificate once the CNAME/TXT records validate. Keep the old zone and
records for 7 days as rollback.

## Cost (pilot, ~200 users)

| Item | Monthly |
| :--- | ---: |
| Container Apps (scale to zero) | $0–10 |
| Cosmos DB free tier | $0 |
| Blob | <$1 |
| Azure Maps | small free allowance, then per 1k |
| Azure OpenAI embeddings | cents at pilot volume |
| Key Vault, DNS, Log Analytics | ~$3–6 |
| ACR Basic | ~$5 |
| **Total** | **~$10–25** |

## Notes and limits

- `infra/main.bicep` was written without `az`/`bicep` installed, so treat it as reviewed-but-uncompiled.
  Run `az bicep build` and fix any schema drift before deploying.
- Cosmos is provisioned at the **free tier** (1,000 RU/s, 25 GB, one account per subscription). The Bicep
  sets 400 RU/s on the database; adjust before real traffic.
- The vector store is a file. On Container Apps it must live on a mounted Azure Files share or it resets on
  every revision. For production, prefer Azure AI Search or Postgres + pgvector.
- `legacy/functions` is reference-only; the Azure edition does not deploy Cloud Functions.
