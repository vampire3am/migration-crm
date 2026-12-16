$ErrorActionPreference = "Stop"
try {
  $resp = Invoke-RestMethod -Uri "http://localhost:3100/api/health" -TimeoutSec 5
  if ($resp.ok) {
    Write-Host "Healthcheck PASSED: $($resp | ConvertTo-Json -Compress)" -ForegroundColor Green
    exit 0
  }
  Write-Host "Healthcheck FAILED" -ForegroundColor Red
  exit 1
} catch {
  Write-Host "Healthcheck ERROR: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
