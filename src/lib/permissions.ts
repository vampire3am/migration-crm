import type { Role } from "@prisma/client";

export const ACTIONS = ["view", "create", "edit", "archive", "restore", "delete", "assign", "approve", "export", "download", "manage"] as const;
export type Action = (typeof ACTIONS)[number];

export const RESOURCES = [
  "dashboard", "leads", "clients", "cases", "documents", "tasks", "appointments", "communications",
  "agreements", "finance", "assessments", "occupations", "eoi", "employers", "partners", "news",
  "knowledge", "ai", "reports", "staff", "settings", "audit", "compliance", "references", "automation",
] as const;
export type Resource = (typeof RESOURCES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  PLATFORM_ADMIN: "Platform Administrator",
  AGENCY_ADMIN: "Agency Administrator",
  DIRECTOR: "Director",
  MIGRATION_AGENT: "Registered Migration Agent",
  CASE_OFFICER: "Case Officer",
  DOCUMENT_OFFICER: "Document Officer",
  COUNSELLOR: "Counsellor",
  RECEPTIONIST: "Receptionist",
  ACCOUNTANT: "Accountant",
  MARKETING_OFFICER: "Marketing Officer",
  REFERRAL_PARTNER: "Referral Partner",
  CLIENT: "Client",
};

export const STAFF_ROLES = (Object.keys(ROLE_LABELS) as Role[]).filter((r) => r !== "CLIENT" && r !== "PLATFORM_ADMIN");

const ALL = [...ACTIONS] as Action[];
const RW: Action[] = ["view", "create", "edit", "archive", "restore", "assign", "export", "download"];
const R: Action[] = ["view"];
const RC: Action[] = ["view", "create", "edit"];

type Matrix = Partial<Record<Resource, Action[]>>;
const everything = (a: Action[]): Matrix => Object.fromEntries(RESOURCES.map((r) => [r, a])) as Matrix;

export const DEFAULT_PERMISSIONS: Record<Role, Matrix> = {
  PLATFORM_ADMIN: everything(ALL),
  AGENCY_ADMIN: everything(ALL),
  DIRECTOR: { ...everything([...RW, "approve"]), settings: R, staff: R, audit: R },
  MIGRATION_AGENT: {
    dashboard: R, leads: RW, clients: RW, cases: [...RW, "approve"], documents: [...RW, "approve"], tasks: RW,
    appointments: RW, communications: RW, agreements: [...RW, "approve"], finance: ["view", "create", "edit", "export"],
    assessments: [...RW, "approve"], occupations: RW, eoi: RW, employers: RW, partners: RC, news: [...RC, "approve"],
    knowledge: RW, ai: R, reports: ["view", "export"], references: [...RW, "approve"], compliance: RC, automation: R,
  },
  CASE_OFFICER: {
    dashboard: R, leads: RC, clients: RW, cases: RW, documents: RW, tasks: RW, appointments: RW, communications: RW,
    agreements: RC, finance: R, assessments: RC, occupations: R, eoi: RW, employers: RW, partners: R, news: R,
    knowledge: RC, ai: R, reports: R, references: R,
  },
  DOCUMENT_OFFICER: {
    dashboard: R, clients: R, cases: R, documents: [...RW, "approve"], tasks: RW, communications: RC, news: R, knowledge: R, ai: R,
  },
  COUNSELLOR: {
    dashboard: R, leads: RW, clients: RC, cases: R, documents: RC, tasks: RW, appointments: RW, communications: RW,
    assessments: RC, occupations: R, news: R, knowledge: R, ai: R, finance: ["view", "create"],
  },
  RECEPTIONIST: {
    dashboard: R, leads: RC, clients: RC, tasks: RC, appointments: RW, communications: RC, documents: ["view", "create"], news: R, knowledge: R,
  },
  ACCOUNTANT: {
    dashboard: R, clients: R, cases: R, finance: [...RW, "approve"], reports: ["view", "export"], tasks: RC, news: R, knowledge: R,
  },
  MARKETING_OFFICER: { dashboard: R, leads: RW, partners: RW, reports: ["view", "export"], news: R, knowledge: R, communications: RC, tasks: RC },
  REFERRAL_PARTNER: { leads: ["view", "create"], dashboard: R },
  CLIENT: {},
};

// Record visibility scope per role; overridable via Setting key "roleScopes".
export type Scope = "agency" | "branch" | "assigned";
export const DEFAULT_SCOPES: Partial<Record<Role, Scope>> = { REFERRAL_PARTNER: "assigned" };
