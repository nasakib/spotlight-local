#!/usr/bin/env pwsh
# Create Firebase App Hosting secrets from the current environment.
#
# SECURITY: this file must never contain literal key values. Export the values
# in your shell (or load .env.local) before running.
#
#   Get-Content .env.local | ForEach-Object {
#     if ($_ -match '^([A-Z0-9_]+)=(.*)$') { Set-Item "Env:$($matches[1])" $matches[2].Trim('"') }
#   }
#   ./scripts/create-secrets.ps1
#
# Note: App Hosting is no longer used by the Azure edition; this is kept for the
# legacy Firebase deployment path.

$PROJECT = $env:FIREBASE_PROJECT_ID
if (-not $PROJECT) { $PROJECT = "your-firebase-project-id" }

$secretNames = @(
    "GEMINI_API_KEY",
    "STRIPE_SECRET_KEY",
    "STRIPE_RESTRICTED_KEY",
    "TICKETMASTER_API_KEY",
    "TICKETMASTER_SECRET_KEY",
    "OPENWEATHERMAP_API_KEY",
    "NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY",
    "NEXT_PUBLIC_PREVIOUS_MESSAGE_CONTENT_ENCRYPTION_KEYS"
)

foreach ($name in $secretNames) {
    $value = [Environment]::GetEnvironmentVariable($name)
    if (-not $value) {
        Write-Host "SKIP $name (not set in the environment)" -ForegroundColor Yellow
        continue
    }

    Write-Host "Creating secret: $name ..." -ForegroundColor Cyan
    $tmpFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tmpFile, $value)

    try {
        npx firebase-tools@latest apphosting:secrets:set $name --project $PROJECT --data-file $tmpFile --non-interactive --force 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Host "  Could not set $name; use the Firebase console." -ForegroundColor Yellow
        } else {
            Write-Host "  OK: $name" -ForegroundColor Green
        }
    } finally {
        Remove-Item $tmpFile -ErrorAction SilentlyContinue
    }
}
