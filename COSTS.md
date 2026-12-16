# Zero-Cost Software & Services Register

All core functionality operates at **$0** using open-source software and local resources.

| Service / Package | Purpose | Licence | Cost | Usage Limits | Free Fallback | Credentials Required |
|---|---|---|---|---|---|---|
| Next.js / React / TypeScript | Full-stack web framework | MIT | $0 | Unlimited (self-hosted) | N/A | No |
| PostgreSQL (`embedded-postgres`) | Relational database | PostgreSQL / MIT | $0 | Local disk/RAM | Standard local PostgreSQL | Local DB credentials in `.env` |
| Prisma ORM | Database schema, migrations, queries | Apache-2.0 | $0 | Unlimited | N/A | `DATABASE_URL` |
| Tailwind CSS / Radix UI / Lucide | UI styling, accessible primitives, icons | MIT | $0 | Unlimited | N/A | No |
| Inter Variable (`@fontsource-variable/inter`) | Self-hosted typography | SIL OFL 1.1 | $0 | Unlimited | System sans-serif | No |
| Recharts / TanStack Table | Charts & data tables | MIT | $0 | Unlimited | HTML tables | No |
| `pdf-lib` | PDF generation (invoices, agreements, reports) | MIT | $0 | Unlimited | Browser print-to-PDF | No |
| `tesseract.js` | Local OCR text extraction | Apache-2.0 | $0 | Local CPU | Manual entry | No |
| `exceljs` / `papaparse` | XLSX & CSV import/export | MIT | $0 | Unlimited | CSV | No |
| `otpauth` / `qrcode` | TOTP 2FA & QR enrolment | MIT | $0 | Unlimited | Recovery codes | No |
| `nodemailer` (optional SMTP) | Email delivery | MIT-0 | $0 | Depends on user's SMTP | Drafts, `mailto:`, WhatsApp click-to-chat | Optional SMTP in `.env` |
| `rss-parser` | Migration & AU news RSS/Atom feeds | MIT | $0 | Public feed rate limits | Manual article entry | No |
| Ollama (optional local AI) | Local LLM summaries & extraction | MIT | $0 | Local RAM/CPU/GPU | Deterministic templates & rules | No |
| ClamAV (`clamscan`, optional) | Local malware scanning | GPL-2.0 | $0 | Local CPU | File signature & size validation | No |
| Vitest / Playwright | Automated unit, integration & E2E tests | MIT / Apache-2.0 | $0 | Unlimited | N/A | No |
