# Administrator Guide

- **Staff & Branches (`/staff`)**: Add staff across 12 roles, record MARN numbers, assign branches, and suspend/reactivate accounts.
- **Agency Settings (`/settings`)**: Configure agency name, ABN, brand colour, timezone, currency (AUD/NPR), tax rate, invoice prefix, bank payment instructions, and public enquiry form.
- **Security & 2FA (`/settings/security`)**: Enable TOTP two-factor authentication, generate recovery codes, change passwords, and revoke active sessions.
- **Compliance (`/compliance`)**: Maintain MARN registration records, complaints register, and conflict-of-interest declarations.
- **Audit Logs (`/audit`)**: Inspect authentication, document download, financial, and case state audit records.
- **Public Deployment Checklist**: Place behind a TLS reverse proxy (Nginx/Caddy/IIS), set `APP_URL=https://your-domain` in `.env`, restrict PostgreSQL port `54329` to localhost, and schedule `.\backup.ps1` with off-site encrypted storage.
