# Changelog

## 0.1.0 (2026-12-15)
- Initial full-stack release of Migration CRM under $0 zero-cost architecture.
- Implemented multi-tenant PostgreSQL schema, custom scrypt + TOTP 2FA auth, 12-role RBAC, and all core CRM, Migration, Finance, Document, Portal, News, AI, Reporting, Worker, and Backup/Restore modules.
- Verified with TypeScript strict check, Vitest unit tests, production `next build`, encrypted backup/restore verification, and Playwright end-to-end browser tests.
