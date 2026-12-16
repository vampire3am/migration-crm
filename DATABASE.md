# Database Schema Overview

PostgreSQL database (`migration_crm`) managed via Prisma ORM (`prisma/schema.prisma`, initial migration `20261215165432_init`).

- **Tenancy & Auth**: `Agency`, `Branch`, `User`, `Session`, `TrustedDevice`, `RecoveryCode`, `LoginEvent`, `AuthToken`, `RolePermission`, `Setting`, `NumberSequence`.
- **Relationships**: `PipelineStage`, `Lead`, `Activity`, `Client`, `Passport`, `Address`, `EducationRecord`, `EmploymentRecord`, `EnglishTest`, `ImmigrationHistory`, `FamilyRelationship`, `Consent`, `ReferralPartner`, `Employer`, `Sponsorship`.
- **Migration**: `VisaSubclass`, `Workflow`, `WorkflowStage`, `VisaCase`, `CaseApplicant`, `CaseStageHistory`, `CaseCorrespondence`, `AssessmentRule`, `Assessment`, `AssessingAuthority`, `Occupation`, `SkillsAssessment`, `Eoi`, `StateNomination`, `StateProgram`.
- **Operations & Finance**: `ChecklistTemplate`, `ChecklistTemplateItem`, `Document`, `DocumentVersion`, `Task`, `TaskComment`, `Deadline`, `ReminderLog`, `Notification`, `Appointment`, `StaffAvailability`, `Message`, `EmailTemplate`, `EmailOutbox`, `AgreementTemplate`, `Agreement`, `Service`, `Quotation`, `Invoice`, `InvoiceItem`, `InstalmentPlan`, `Payment`, `PaymentAllocation`, `Refund`, `CreditNote`, `Expense`, `ClientFundTransaction`.
- **Intelligence & Governance**: `NewsSource`, `NewsArticle`, `ArticleUserState`, `KnowledgeArticle`, `AutomationRule`, `Job`, `AuditLog`, `Complaint`, `ConflictOfInterest`, `SavedView`, `Favourite`, `RecentView`, `BackupRecord`.
