# Installation Guide (Windows)

## Prerequisites
- Windows 10/11
- Node.js 22+ (`node -v`)

## First-Time Setup
1. Open PowerShell in `C:\Users\Arun\.gemini\antigravity\scratch\migration-crm`.
2. Run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1
   ```
   This generates `.env` with secure random secrets (`APP_SECRET`, `BACKUP_KEY`, `PG_PASSWORD`), installs npm dependencies, starts the embedded PostgreSQL database, applies Prisma migrations, and builds the Next.js production app.
3. Start the CRM:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\start.ps1
   ```
   Or double-click `START-CRM.bat`.
4. Open `http://localhost:3100` to create your agency and first administrator account.

## Updating
1. Stop the CRM (`.\stop.ps1`).
2. Create a backup (`.\backup.ps1`).
3. Pull changes, run `npm.cmd install`, `.\node_modules\.bin\prisma.cmd migrate deploy`, `npm.cmd run build`, and `.\start.ps1`.
