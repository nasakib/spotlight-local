#!/bin/bash
# setup-backups.sh
# Script to enable daily backups with a 7-day retention policy for Firestore.
# Requires gcloud CLI to be authenticated.

PROJECT_ID="your-firebase-project-id"

echo "Setting up daily backups for Firestore in project: $PROJECT_ID"

# Enable Point-in-Time Recovery (PITR) to allow recovery up to 7 days in the past
gcloud alpha firestore databases update "(default)" \
  --project="$PROJECT_ID" \
  --point-in-time-recovery=ENABLE

# Create a daily backup schedule
gcloud alpha firestore backups schedules create \
  --database="(default)" \
  --project="$PROJECT_ID" \
  --recurrence=daily \
  --retention=7d

echo "Backups and PITR successfully configured."
