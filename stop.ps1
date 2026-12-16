$ErrorActionPreference = "SilentlyContinue"
Set-Location $PSScriptRoot

foreach ($f in @(".run\web.pid", ".run\worker.pid")) {
  if (Test-Path $f) {
    $pidVal = Get-Content $f
    if ($pidVal) { Stop-Process -Id ([int]$pidVal) -Force }
    Remove-Item $f -Force
  }
}

.\node_modules\.bin\tsx.cmd scripts/db.ts stop
if (Test-Path ".run\pg.pid") {
  $pgPid = Get-Content ".run\pg.pid"
  if ($pgPid) { Stop-Process -Id ([int]$pgPid) -Force }
  Remove-Item ".run\pg.pid" -Force
}
Write-Host "Migration CRM stopped." -ForegroundColor Yellow
