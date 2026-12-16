import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { DocumentsClient } from "./documents-client";

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ clientId?: string; caseId?: string; status?: string }> }) {
  const ctx = await requireStaff("documents");
  const sp = await searchParams;
  const where: Record<string, unknown> = { agencyId: ctx.agencyId, archivedAt: null };
  if (sp.clientId) where.clientId = sp.clientId;
  if (sp.caseId) where.caseId = sp.caseId;
  if (sp.status) where.status = sp.status;

  const [docs, clients, cases] = await Promise.all([
    db.document.findMany({ where, include: { versions: { orderBy: { versionNo: "desc" }, take: 3 } }, orderBy: { updatedAt: "desc" }, take: 100 }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, number: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" }, take: 200 }),
    db.visaCase.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, number: true, subclassCode: true }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);

  return (
    <div>
      <PageHeader title="Documents" subtitle="Private encrypted-at-rest storage with versioning, verification, and OCR" />
      <DocumentsClient
        docs={docs}
        clients={clients}
        cases={cases}
        defaultClientId={sp.clientId || ""}
        defaultCaseId={sp.caseId || ""}
        canCreate={can(ctx, "documents", "create")}
        canApprove={can(ctx, "documents", "approve")}
      />
    </div>
  );
}
