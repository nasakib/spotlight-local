# Start the Firebase emulators with the portable JRE, then the app against them.
# Usage: .\scripts\demo-emulator.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jre = Get-ChildItem -LiteralPath "$env:USERPROFILE\.spotlight\jre" -Recurse -Filter java.exe -ErrorAction SilentlyContinue |
  Select-Object -First 1
if (-not $jre) {
  throw "Portable JRE not found under $env:USERPROFILE\.spotlight\jre. Download Temurin JRE 21 and extract it there."
}
$env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $jre.FullName)
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
$env:NEXT_PUBLIC_USE_FIREBASE_EMULATORS = 'true'

function Test-Port([int]$port) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $client.Connect('127.0.0.1', $port)
    $client.Close()
    return $true
  } catch { return $false }
}

Write-Host "Starting emulators (auth, firestore, storage)..." -ForegroundColor Cyan
$firebase = Join-Path $env:APPDATA 'npm\firebase.cmd'
if (-not (Test-Path $firebase)) { $firebase = 'firebase' }
$emulators = Start-Process -FilePath $firebase -ArgumentList 'emulators:start','--only','auth,firestore,storage','--project','your-firebase-project-id' -WorkingDirectory $root -PassThru
try {
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 2
    if ((Test-Port 8080) -and (Test-Port 9099) -and (Test-Port 9199)) { $ready = $true; break }
  }
  if (-not $ready) { throw 'Emulators did not become ready on 8080/9099/9199' }
  Write-Host "Emulators ready (UI http://127.0.0.1:4000). Starting app..." -ForegroundColor Green
  npm run dev
} finally {
  if ($emulators -and -not $emulators.HasExited) { Stop-Process -Id $emulators.Id -Force -ErrorAction SilentlyContinue }
  Get-Process java -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\.spotlight\jre\*' } | Stop-Process -Force -ErrorAction SilentlyContinue
}
