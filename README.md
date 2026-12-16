# Migration CRM

A full-stack, multi-tenant capable **Australian Migration and Visa Management CRM** built with Next.js App Router, TypeScript, Prisma, PostgreSQL, and Tailwind CSS under a strict **$0** zero-cost architecture.

## Quick Start (Windows)

1. Open PowerShell in `C:\Users\Arun\.gemini\antigravity\scratch\migration-crm`.
2. Run initial setup (only needed once):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1
   ```
3. Start the database, background worker, and web server:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\start.ps1
   ```
   Or double-click `START-CRM.bat`.
4. Open `http://localhost:3100` in your browser.
5. Complete the **Initial Agency Setup** (`/setup`) to create your agency and first administrator account.
6. To stop all services cleanly:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\stop.ps1
   ```
   Or double-click `STOP-CRM.bat`.

## Core Modules

- **Workspace**: Executive Dashboard (real DB aggregates & Recharts), My Workspace, Calendar, Tasks & Deadlines, Notifications.
- **Relationships**: Leads (Table & Kanban, scoring, duplicate detection, transactional conversion), Clients (360° profile), Family Members, Employers, Referral Partners.
- **Migration**: Visa Cases (16-stage workflow, approvals, lodgement verification, decisions), Visa Subclasses, PR Points & Eligibility Calculator (189/190/491 with rule verification), Occupations (CSV import), Skills Assessments, EOI/ROI/State Nomination, Sponsorships.
- **Operations**: Private Document Storage (versioning, preview, OCR via Tesseract.js, checklists), Document Templates, Appointments (conflict check, ICS export), Communications (Email outbox, templates, portal messaging), Service Agreements (PDF & client acceptance), Workflows.
- **Finance**: Overview, Service Catalogue, Quotations, Sequential Tax Invoices (AUD/NPR, `decimal.js`, PDF), Partial Payments & Bank Reconciliation, Expenses, Client Funds Ledger.
- **Intelligence**: Australian Migration News & RSS/Atom Feed Centre, Knowledge Base, Local AI Assistant (optional Ollama with deterministic fallback).
- **Management**: Reports & Analytics (CSV, XLSX, PDF export), Staff & Branches (12 roles), Audit Logs, Compliance (MARN, Complaints, Conflicts), Settings, Account & 2FA (TOTP + recovery codes).
- **Client Portal (`/portal`)**: Isolated client login for application progress, document uploads, agreement signing, invoices, and messaging.

## Optional Configuration (`.env`)

- **SMTP**: Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` to enable email sending. Without SMTP, emails save as drafts.
- **Local AI (Ollama)**: Set `OLLAMA_URL` (e.g. `http://localhost:11434`) and `OLLAMA_MODEL` to enable local LLM assistance.

## Backups & Restore

- Create encrypted backup: `.\backup.ps1` (uses `BACKUP_KEY` from `.env`, stored in `./backups/`).
- Restore into an isolated database: `.\restore.ps1 -BackupFile .\backups\<file>.mcrmbak -TargetDb migration_crm_restore`.
- Keep a copy of `.env` (`BACKUP_KEY`) **offline**, separate from backup files.
