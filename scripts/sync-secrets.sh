#!/bin/bash

# This script syncs secrets from .env.local to Google Cloud Secret Manager.
# It requires the gcloud CLI to be installed and authenticated.

PROJECT_ID="your-firebase-project-id"
ENV_FILE=".env.local"

if [ ! -f "$ENV_FILE" ]; then
  echo "Error: $ENV_FILE not found."
  exit 1
fi

# List of secrets to sync
SECRETS=(
  "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY"
  "GOOGLE_MAPS_API_KEY"
  "NEXT_PUBLIC_GOOGLE_API_KEY"
  "OPENWEATHERMAP_API_KEY"
  "VERTEX_API_KEY"
  "FIREBASE_SERVICE_ACCOUNT_BASE64"
)

echo "Starting secret sync for project: $PROJECT_ID"

for SECRET_NAME in "${SECRETS[@]}"; do
  # Extract value from .env.local
  VALUE=$(grep "^$SECRET_NAME=" "$ENV_FILE" | cut -d'=' -f2- | sed 's/^"//;s/"$//;s/^'\'//';s/'\'$//')
  
  if [ -z "$VALUE" ]; then
    echo "Warning: $SECRET_NAME not found in $ENV_FILE. Skipping."
    continue
  fi

  echo "Updating $SECRET_NAME..."

  # Check if secret exists
  if ! gcloud secrets describe "$SECRET_NAME" --project="$PROJECT_ID" >/dev/null 2>&1; then
    echo "Creating secret $SECRET_NAME..."
    gcloud secrets create "$SECRET_NAME" --project="$PROJECT_ID" --replication-policy="automatic"
  fi

  # Add new version
  echo -n "$VALUE" | gcloud secrets versions add "$SECRET_NAME" --project="$PROJECT_ID" --data-file=-
done

echo "Secret sync complete!"
