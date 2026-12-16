$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
.\node_modules\.bin\tsx.cmd scripts/backup.ts @args
