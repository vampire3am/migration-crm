# Integrations & Configuration Status

| Integration | Status | Configuration | Free Fallback |
|---|---|---|---|
| **PostgreSQL** | Active (local embedded) | Automatic via `setup.ps1` / `scripts/db.ts` | N/A |
| **SMTP Email** | Optional (awaits config) | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `.env` | Drafts in Outbox, `mailto:` links, WhatsApp click-to-chat |
| **Local AI (Ollama)** | Optional (awaits config) | Set `OLLAMA_URL`, `OLLAMA_MODEL` in `.env` | Deterministic case/document summaries & templates |
| **OCR (Tesseract.js)** | Active (local) | Built-in for PNG/JPEG/WEBP images | Manual text entry |
| **RSS/Atom News** | Active | Pre-seeded Australian news feeds; add official feeds in `/news` | Manual article entry |
| **ImmiAccount / SkillSelect** | External manual step | No public API; lodgement requires explicit external verification & TRN/evidence entry | Manual verified workflow |
| **Payment Gateways** | Not required ($0 policy) | Configure bank transfer details in `/settings` | Manual bank transfer recording & verification |
