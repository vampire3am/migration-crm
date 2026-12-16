# Test & Verification Results

**Date**: 2026-12-15
**Environment**: Windows, Node v26.4.0, Embedded PostgreSQL 17, Next.js 15.5.29 production build (`http://localhost:3100`).

## Automated Checks

| Check | Command | Result | Notes |
|---|---|---|---|
| TypeScript | `.\node_modules\.bin\tsc.cmd --noEmit` | **PASSED** (exit 0) | Strict mode, 0 errors |
| Unit Tests | `.\node_modules\.bin\vitest.cmd run` | **PASSED** (5/5) | `scrypt` hashing, password rules, RBAC defaults, filename sanitization, `decimal.js` |
| Production Build | `npm.cmd run build` | **PASSED** (exit 0) | 52 routes compiled cleanly |
| Healthcheck | `.\healthcheck.ps1` | **PASSED** | `{"ok":true,"db":"up"}` |
| Backup & Restore | `.\backup.ps1` + `.\restore.ps1` | **PASSED** | AES-256-GCM `.mcrmbak` (81 tables, 202 rows) verified & restored into isolated `migration_crm_restore` DB |
| Playwright E2E | `.\node_modules\.bin\playwright.cmd test` | **PASSED** (1/1, 18.4s) | 0 console errors, 0 page errors; tested setup/login, lead creation & conversion, client portal invite, visa case & checklist, invoice + partial/full payment, agreement send, all 31 routes (`< 400`), client portal login, staff-route isolation, and digital agreement acceptance |
