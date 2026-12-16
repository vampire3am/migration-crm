param(
  [Parameter(Mandatory=$true)][string]$BackupFile,
  [string]$TargetDb = "migration_crm_restore"
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
.\node_modules\.bin\tsx.cmd scripts/restore.ts $BackupFile "--target-db=$TargetDb"
