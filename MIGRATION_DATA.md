# Data migration — Firebase to Azure

**Status (2026-11-30):** Firestore data imported into Cosmos DB. Auth accounts and media are not migrated yet.

## What came across

| Source | Volume | Destination | State |
| :--- | ---: | :--- | :--- |
| Firestore documents | **310** across 23 collections | Cosmos DB `spotlight`, 23 containers | **done** |
| Firebase Auth users | 270 | Entra External ID | not started |
| Cloud Storage objects | 27 (18.6 MB) | Blob `media` | **blocked** (GCP billing closed) |

Local copies of everything exported live in `C:\Users\natsa\Documents\_BACKUPS\firestore-rest-2026-11-30\`.

### Verification (re-import after qualified ids)

Counts in Cosmos now match the source exactly: 310 documents across 22 non-empty containers.

~~~text
  1 businesses      13 chat          15 chat_threads   20 comments
  1 communities      8 connections    5 events         15 ledger
  3 likes            5 members       99 messages       17 notifications
  5 publicPlans      4 reposts       16 saved_plans    14 saved_spots
 17 social_posts     1 social_stories 1 transactions    1 tribes
 37 users           12 votes
~~~

Before the fix, votes were 4/12, members 1/5 and likes 2/3 — the collisions described below.

## Cosmos document shape

- One container per Firestore collection, partition key **`/id`**.
- Firestore REST typed values are unwrapped (maps, arrays, timestamps, geopoints).
- Original path metadata is preserved as `sourceCollection`, `sourcePath`, `sourceCreateTime`,
  `sourceUpdateTime`, and `sourceParentPath` for subcollection documents.
- **Subcollection ids are qualified.** Firestore ids are only unique inside a parent
  (`votes/{userId}` repeats across posts). Those documents get
  `id = <parentPath with / -> __>__<originalId>` and keep the original in `sourceId`.
  Without this, votes/members/likes overwrite each other (observed: 12 votes became 4).

## Authentication to Cosmos

The account **rejects master-key auth** (401 on every signed request, including with the official SDK).
Entra (AAD) auth works:

~~~powershell
$env:COSMOS_TOKEN = az account get-access-token --resource https://cosmos.azure.com --query accessToken -o tsv
~~~

The signed-in user holds **Cosmos DB Built-in Data Contributor** on the account. The deployed app should use
its **managed identity** with the same role, not a connection string.

## Re-running the import

~~~powershell
# 1. convert the Firestore export (unwraps typed values, flattens paths)
node scripts/firestore-to-cosmos.mjs ..\_BACKUPS\firestore-rest-2026-11-30 cosmos-export

# 2. import (AAD token)
$env:COSMOS_ENDPOINT = az cosmosdb show -g sl-dev -n sl-cosmos-2bev7mjw4kz62 --query documentEndpoint -o tsv
$env:COSMOS_TOKEN   = az account get-access-token --resource https://cosmos.azure.com --query accessToken -o tsv
python scripts/import_cosmos.py cosmos-export --verify
~~~

Both steps are idempotent: root documents upsert in place, subcollection documents keep their qualified ids.

## Auth migration (next)

270 users are in `auth_users.json` with password hashes and salts. Entra cannot import Firebase's modified
scrypt hashes. Two routes:

1. **Forced reset** — create users in Entra with a random password and email a reset link. Simple, but every
   user must act.
2. **Lazy migration** (preferred) — a temporary credential endpoint verifies the Firebase scrypt hash on first
   login, then provisions the Entra user. Needs the Firebase hashing parameters (present in the export) and
   about a week of work.

## Media (blocked)

The 27 Storage objects return `403 — billing account closed`. The manifest is at
`_BACKUPS/firestore-rest-2026-11-30/storage_manifest.json`. Options: settle the GCP account, ask support to
export the bucket under a case, or accept the loss and re-upload from local originals if any exist.