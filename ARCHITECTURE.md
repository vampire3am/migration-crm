# Architecture

- **Pattern**: Modular monolith using Next.js 15 App Router, React 19, TypeScript strict mode, Prisma ORM 6, and PostgreSQL (`embedded-postgres` v17 local instance).
- **Multi-Tenant Isolation**: Every tenant entity includes `agencyId` derived exclusively from the authenticated server session (`src/server/auth.ts`). Client-supplied tenant IDs are never trusted.
- **Authorization**: Server-side RBAC across 12 roles (`src/lib/permissions.ts`) with resource/action matrix (`view`, `create`, `edit`, `archive`, `restore`, `delete`, `assign`, `approve`, `export`, `download`, `manage`) and record-level scope (`agency`, `branch`, `assigned`).
- **Storage**: Private local filesystem (`./storage/<agencyId>/<uuid>`) outside `public/`. All downloads stream through authenticated `/api/documents/[id]/download` with ownership/role checks and audit logging.
- **Background Worker**: `worker/index.ts` polls the PostgreSQL `Job` table, recovers stale locks on restart, processes `email.send` and `news.sync` jobs with retry/dead-letter handling, and evaluates `Deadline` reminder intervals with `ReminderLog` deduplication.
- **Financial Precision**: All monetary calculations use `decimal.js` and PostgreSQL `DECIMAL(14,2)` columns with gap-free `NumberSequence` numbering.
