# Backup & Restore Guide

## Creating an Encrypted Backup
```powershell
powershell -ExecutionPolicy Bypass -File .\backup.ps1
```
Backups are saved to `./backups/migration-crm-<timestamp>.mcrmbak` (gzip-compressed `pg_dump` + `./storage` files, encrypted with AES-256-GCM using `BACKUP_KEY` from `.env`).

## Verifying a Backup Without Modifying Data
```powershell
.\node_modules\.bin\tsx.cmd scripts/restore.ts .\backups\<file>.mcrmbak --verify-only
```

## Restoring into an Isolated Database
```powershell
powershell -ExecutionPolicy Bypass -File .\restore.ps1 -BackupFile .\backups\<file>.mcrmbak -TargetDb migration_crm_restore
```

## Offline Backup Recommendation
Keep a copy of `.env` (`BACKUP_KEY`) **separate** from your `.mcrmbak` files (e.g., encrypted USB drive or password manager) and copy `.mcrmbak` archives to an external drive regularly.
