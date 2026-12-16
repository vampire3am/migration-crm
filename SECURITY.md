# Security & Compliance

- **Password Hashing**: `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`) with 16-byte random salt and `timingSafeEqual`.
- **Sessions**: 32-byte random token stored as SHA-256 hash in PostgreSQL `Session` table, transmitted via `HttpOnly`, `SameSite=Lax` cookie (`mcrm_session`).
- **Two-Factor Authentication**: TOTP (`otpauth`) with AES-256-GCM encrypted secrets (`APP_SECRET`) and 10 single-use SHA-256 hashed recovery codes.
- **Rate Limiting**: `LoginEvent` tracks failed logins by email (5/15min) and IP (20/15min), plus account lockout after 10 consecutive failures.
- **Tenant & Client Isolation**: Every database query in staff routes filters by `ctx.agencyId` (from session, never client input) and role scope. Client Portal (`requireClient`) restricts access to `ctx.clientId`.
- **Private Document Storage**: Files stored outside `public/` under `./storage/<agencyId>/<uuid>`, validated by MIME type and magic-byte file signatures, streamed via `/api/documents/[id]/download` with authorization and audit logging.
- **HTTP Headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and `Content-Security-Policy` configured in `next.config.ts`.
- **Compliance Notice**: Australian Privacy Act 1988 (APPs), OMARA Code of Conduct, and trust/client-money obligations require review by a qualified Registered Migration Agent / legal practitioner before production use.
