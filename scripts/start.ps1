$ErrorActionPreference = "Stop"

Set-Location (Join-Path $PSScriptRoot "..")

docker build -t pm-app .
docker rm -f pm-app 2>$null

$envArgs = @()
if (Test-Path .env) {
    $envArgs = @("--env-file", ".env")
}

New-Item -ItemType Directory -Force -Path backend/data | Out-Null
docker run -d --name pm-app -p 8000:8000 @envArgs `
    -v "${PWD}/backend/data:/app/backend/data" `
    pm-app

Write-Host "Running at http://localhost:8000"
