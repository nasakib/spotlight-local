#!/usr/bin/env python
"""
Import the converted Firestore export into Cosmos DB using an Entra token.

  COSMOS_ENDPOINT=... COSMOS_TOKEN=... python scripts/import_cosmos.py <cosmosJsonlDir> [--verify]

The account used here rejects master-key auth (Entra-only), so the caller passes
an access token for https://cosmos.azure.com obtained with:
  az account get-access-token --resource https://cosmos.azure.com --query accessToken -o tsv
"""
import json
import os
import sys
import time

from azure.core.credentials import AccessToken
from azure.cosmos import CosmosClient
from azure.cosmos.exceptions import CosmosHttpResponseError


class StaticTokenCredential:
    def __init__(self, token: str):
        self._token = token

    def get_token(self, *scopes, **kwargs):
        return AccessToken(self._token, int(time.time()) + 3600)


RENAME = {
    "_collection": "sourceCollection",
    "_path": "sourcePath",
    "_createTime": "sourceCreateTime",
    "_updateTime": "sourceUpdateTime",
    "_parentPath": "sourceParentPath",
}


def normalise(doc):
    for old, new in RENAME.items():
        if old in doc:
            doc[new] = doc.pop(old)
    # Firestore subcollection document ids are only unique within their parent.
    # Cosmos /id partitioning needs a globally unique key, so qualify them.
    parent = doc.get("sourceParentPath")
    if parent:
        doc["sourceId"] = doc["id"]
        doc["id"] = parent.replace("/", "__") + "__" + doc["id"]
    return doc


def main():
    endpoint = os.environ.get("COSMOS_ENDPOINT")
    token = os.environ.get("COSMOS_TOKEN")
    directory = sys.argv[1] if len(sys.argv) > 1 else None
    verify = "--verify" in sys.argv
    if not endpoint or not token or not directory:
        print("usage: COSMOS_ENDPOINT=... COSMOS_TOKEN=... import_cosmos.py <dir> [--verify]")
        return 1

    client = CosmosClient(endpoint, credential=StaticTokenCredential(token))
    db = client.get_database_client("spotlight")
    totals = {}
    failed = 0

    for name in sorted(os.listdir(directory)):
        if not name.endswith(".jsonl"):
            continue
        path = os.path.join(directory, name)
        with open(path, encoding="utf-8") as handle:
            docs = [json.loads(line) for line in handle if line.strip()]
        if not docs:
            continue

        for doc in docs:
            doc = normalise(doc)
            container = doc.get("sourceCollection") or name.replace(".jsonl", "")
            doc_id = str(doc.get("id", ""))
            if not doc_id or any(ch in doc_id for ch in "/\\?#"):
                print("  ! skipping invalid id in", container, repr(doc_id))
                failed += 1
                continue

            attempt = 0
            while True:
                try:
                    db.get_container_client(container).upsert_item(doc)
                    totals[container] = totals.get(container, 0) + 1
                    break
                except CosmosHttpResponseError as error:
                    attempt += 1
                    if error.status_code in (429, 449, 503) and attempt <= 6:
                        time.sleep(0.4 * attempt)
                        continue
                    failed += 1
                    if failed <= 8:
                        print("  !", container, doc_id, error.status_code, str(error)[:120])
                    break

        print(f"{totals.get(docs[0].get('sourceCollection', ''), 0):5d} {name}")

    print("--- totals ---")
    for container, count in sorted(totals.items(), key=lambda item: -item[1]):
        print(f"{count:5d} {container}")
    print("imported", sum(totals.values()), "documents;", failed, "failed")

    if verify:
        print("--- verification ---")
        for container in sorted(totals):
            try:
                rows = list(db.get_container_client(container).query_items(
                    "SELECT VALUE COUNT(1) FROM c", enable_cross_partition_query=True))
                print(f"{rows[0]:5d} {container}")
            except Exception as error:  # noqa: BLE001
                print("  ?", container, str(error)[:100])
    return 0


if __name__ == "__main__":
    sys.exit(main())
