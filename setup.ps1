$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "=== Migration CRM Setup ===" -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 22+ is required. Install from https://nodejs.org/"
}

if (-not (Test-Path ".env")) {
  node -e "
    const fs = require('fs');
    const crypto = require('crypto');
    const pgPass = crypto.randomBytes(18).toString('hex');
    const appSecret = crypto.randomBytes(32).toString('base64');
    const backupKey = crypto.randomBytes(32).toString('base64');
    const env = [
      'PG_PORT=54329',
      'PG_USER=crm_app',
      'PG_PASSWORD=' + pgPass,
      'DATABASE_URL=postgresql://crm_app:' + pgPass + '@localhost:54329/migration_crm',
      'APP_URL=http://localhost:3100',
      'PORT=3100',
      'APP_SECRET=' + appSecret,
      'BACKUP_KEY=' + backupKey,
      'SESSION_DAYS=7',
      'STORAGE_DIR=./storage',
      'BACKUP_DIR=./backups',
      'MAX_UPLOAD_MB=20',
      'SMTP_HOST=',
      'SMTP_PORT=587',
      'SMTP_SECURE=false',
      'SMTP_USER=',
      'SMTP_PASS=',
      'SMTP_FROM=',
      'OLLAMA_URL=',
      'OLLAMA_MODEL=',
      'CLAMSCAN_PATH='
    ].join('\n') + '\n';
    fs.writeFileSync('.env', env);
  "
  Write-Host "Generated .env with local secrets." -ForegroundColor Green
}

Write-Host "Installing npm dependencies..."
npm.cmd install --no-audit --no-fund

Write-Host "Starting PostgreSQL..."
$pgProc = Start-Process -FilePath ".\node_modules\.bin\tsx.cmd" -ArgumentList "scripts/db.ts start --daemon" -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 5

Write-Host "Applying database migrations..."
.\node_modules\.bin\prisma.cmd migrate deploy

Write-Host "Building production application..."
npm.cmd run build

Write-Host "Setup complete! Run .\start.ps1 or double-click START-CRM.bat to launch." -ForegroundColor Green
