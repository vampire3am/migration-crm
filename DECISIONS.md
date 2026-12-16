# Architecture & Engineering Decisions

1. **Embedded PostgreSQL (`embedded-postgres`)**: Selected so PostgreSQL runs locally with zero external installation or paid cloud dependency while preserving full PostgreSQL migrations, transactions, and `pg_dump`/`psql` backups.
2. **Modular Monolith**: Next.js App Router + Server Actions + Route Handlers + single background worker avoids microservice overhead while keeping clear module boundaries.
3. **Custom Session + TOTP Auth**: Implemented using Node `crypto.scrypt`, SHA-256 hashed session tokens in `HttpOnly` cookies, AES-256-GCM encrypted TOTP secrets (`otpauth`), and `LoginEvent` rate limiting — zero external auth SaaS dependencies.
4. **Preliminary Points Calculation Guard**: Seeded 189/190/491 points rules are marked `PENDING_REVIEW` until a Registered Migration Agent verifies them, preventing unverified legal conclusions.
5. **Encrypted Backup Format (`MCRMBAK1`)**: Combines `pg_dump` SQL + private storage files, gzip-compressed and encrypted with AES-256-GCM using `BACKUP_KEY`.
