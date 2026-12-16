$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force -Path ".run" | Out-Null

Write-Host "Starting PostgreSQL..."
$pg = Start-Process -FilePath ".\node_modules\.bin\tsx.cmd" -ArgumentList "scripts/db.ts start --daemon" -PassThru -WindowStyle Hidden
$pg.Id | Set-Content ".run\pg.pid"
Start-Sleep -Seconds 4

Write-Host "Starting Background Worker..."
$worker = Start-Process -FilePath ".\node_modules\.bin\tsx.cmd" -ArgumentList "worker/index.ts" -PassThru -WindowStyle Hidden
$worker.Id | Set-Content ".run\worker.pid"

Write-Host "Starting Migration CRM Web Server on http://localhost:3100 ..."
$web = Start-Process -FilePath "npm.cmd" -ArgumentList "run start" -PassThru -WindowStyle Hidden
$web.Id | Set-Content ".run\web.pid"

Start-Sleep -Seconds 4
& "$PSScriptRoot\healthcheck.ps1"
Write-Host "Migration CRM is running at http://localhost:3100" -ForegroundColor Green
