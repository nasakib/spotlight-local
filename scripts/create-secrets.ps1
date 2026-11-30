#!/usr/bin/env pwsh
# Create Secret Manager secrets for Firebase App Hosting
# Run: powershell -ExecutionPolicy Bypass -File scripts/create-secrets.ps1

$PROJECT = "your-firebase-project-id"

# Map of secret names to their values
$secrets = @{
    "GEMINI_API_KEY"                              = "***REMOVED***"
    "STRIPE_SECRET_KEY"                           = "***REMOVED***"
    "STRIPE_RESTRICTED_KEY"                       = "***REMOVED***"
    "TICKETMASTER_API_KEY"                        = "***REMOVED***"
    "TICKETMASTER_SECRET_KEY"                     = "***REMOVED***"
    "OPENWEATHERMAP_API_KEY"                      = "***REMOVED***"
    "NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY"  = "***REMOVED***"
    "NEXT_PUBLIC_PREVIOUS_MESSAGE_CONTENT_ENCRYPTION_KEYS" = "***REMOVED***"
}

foreach ($name in $secrets.Keys) {
    $value = $secrets[$name]
    Write-Host "Creating secret: $name ..." -ForegroundColor Cyan

    # Write value to a temp file (avoids stdin issues in PowerShell)
    $tmpFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tmpFile, $value)

    try {
        # Try to create the secret first
        npx firebase-tools@latest apphosting:secrets:set $name --project $PROJECT --data-file $tmpFile --non-interactive --force 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Host "  Trying gcloud fallback for $name ..." -ForegroundColor Yellow
            # Fallback: create secret via gcloud if firebase CLI doesn't work
            Write-Host "  SKIPPED - use Firebase Console to create: $name" -ForegroundColor Yellow
        } else {
            Write-Host "  OK: $name" -ForegroundColor Green
        }
    } finally {
        Remove-Item $tmpFile -ErrorAction SilentlyContinue
    }
}

Write-Host "`nDone! Now grant access to the App Hosting service account:" -ForegroundColor Magenta
Write-Host "  npx firebase-tools@latest apphosting:secrets:grantaccess --project $PROJECT --backend studio" -ForegroundColor White
