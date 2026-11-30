# Deploy the Azure edition foundation.
# Usage: .\infra\deploy.ps1 -ResourceGroup sl-dev -Acr slacrspotlight01
param(
  [string]$Subscription = 'sL',
  [string]$ResourceGroup = 'sl-dev',
  [string]$Acr = 'slacrspotlight01',
  [string]$PublicUrl = 'https://spotlight-local.info',
  [string]$ImageTag = 'latest'
)

$ErrorActionPreference = 'Stop'
az account set --subscription $Subscription | Out-Null
$root = Split-Path -Parent $PSScriptRoot
$loginServer = "$Acr.azurecr.io"

Write-Host "Reading ACR credentials..." -ForegroundColor Cyan
$user = az acr credential show -n $Acr --query username -o tsv
$pass = az acr credential show -n $Acr --query "passwords[0].value" -o tsv

Write-Host "Validating Bicep..." -ForegroundColor Cyan
az bicep build --file "$PSScriptRoot/main.bicep" --outfile "$PSScriptRoot/main.json" | Out-Null

Write-Host "Deploying to $ResourceGroup..." -ForegroundColor Cyan
az deployment group create `
  -g $ResourceGroup `
  -f "$PSScriptRoot/main.bicep" `
  -p image="$loginServer/spotlight-local:$ImageTag" `
     acrLoginServer=$loginServer `
     acrUsername=$user `
     acrPassword=$pass `
     publicUrl=$PublicUrl `
  --query "properties.outputs" -o json

Write-Host "Health check:" -ForegroundColor Green
$fqdn = az containerapp show -g $ResourceGroup -n sl-app --query properties.latestRevisionFqdn -o tsv
Write-Host "https://$fqdn/api/health"
