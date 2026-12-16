# Feature Verification Matrix

| Module | Implementation | Database | Backend | Frontend | Test Status | Notes |
|---|---|---|---|---|---|---|
| Auth, Setup, 2FA & RBAC | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Setup, login, 2FA TOTP, recovery codes, 12 roles |
| Executive Dashboard & Workspace | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Real DB queries, filters, Recharts |
| Leads & Public Enquiry Form | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Table/Kanban, scoring, dedupe, transactional convert |
| Clients & Family Linking | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | 360° tabs, family links, portal invite |
| Visa Cases, Subclasses & Workflows | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | 16 stages, checklists, RFI, decisions |
| Employers, Sponsorships & Partners | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | ABN, SBS/Nomination/LMT, partner tracking |
| Documents & Private Storage | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Magic-byte check, versioning, OCR, private download |
| Tasks, Deadlines & Worker | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Persistent `Job` queue, reminder deduplication |
| Appointments & Calendar | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Conflict prevention, `.ics` export |
| Communications & Outbox | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | REQUIRES CONFIGURATION | Drafts/portal messages work; SMTP optional in `.env` |
| PR Points & Occupations | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | 189/190/491 rules, CSV import, agent verification |
| EOI, ROI & State Nomination | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Manual SkillSelect & 8 states/territories |
| Finance, Invoices, Payments & Funds | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | `decimal.js`, AUD/NPR, PDF, partial payments |
| Service Agreements | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Merge fields, client acceptance, PDF |
| Client Portal (`/portal`) | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Strict client isolation verified in Playwright |
| Migration News & Knowledge Base | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | RSS/Atom sync, source health, SOPs |
| Local AI Assistant (`/ai`) | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | Deterministic fallback active; Ollama optional |
| Reports & Exports | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | CSV, XLSX, PDF exports |
| Compliance, Audit & Settings | IMPLEMENTED | VERIFIED | VERIFIED | VERIFIED | VERIFIED | MARN, complaints, conflicts, audit log |
| Encrypted Backup & Restore | IMPLEMENTED | VERIFIED | VERIFIED | N/A | VERIFIED | AES-256-GCM `.mcrmbak` verified |
