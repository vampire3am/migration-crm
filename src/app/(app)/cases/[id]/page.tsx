import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireStaff, scopeWhere } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { CaseDetail } from "./case-detail";

export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("cases");
  const { id } = await params;

  const c = await db.visaCase.findFirst({
    where: { id, ...scopeWhere(ctx, "case") },
    include: {
      client: true,
      stageHistory: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!c) notFound();

  const [wf, docs, tasks, correspondence, deadlines] = await Promise.all([
    c.workflowId ? db.workflow.findUnique({ where: { id: c.workflowId }, include: { stages: { orderBy: { position: "asc" } } } }) : null,
    db.document.findMany({ where: { agencyId: ctx.agencyId, caseId: c.id, archivedAt: null }, orderBy: { createdAt: "desc" } }),
    db.task.findMany({ where: { agencyId: ctx.agencyId, caseId: c.id }, orderBy: { dueAt: "asc" } }),
    db.caseCorrespondence.findMany({ where: { agencyId: ctx.agencyId, caseId: c.id }, orderBy: { receivedAt: "desc" } }),
    db.deadline.findMany({ where: { agencyId: ctx.agencyId, caseId: c.id }, orderBy: { dueDate: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader
        title={`${c.number} · Subclass ${c.subclassCode}`}
        subtitle={`${c.client.firstName} ${c.client.lastName} (${c.client.number}) · Stage: ${c.stage}`}
        breadcrumbs={[{ label: "Cases", href: "/cases" }, { label: c.number }]}
      />
      <CaseDetail
        visaCase={c}
        stages={wf?.stages.map((s) => s.name) || []}
        docs={docs}
        tasks={tasks}
        correspondence={correspondence}
        deadlines={deadlines}
        canEdit={can(ctx, "cases", "edit")}
        canApprove={can(ctx, "cases", "approve")}
        canArchive={can(ctx, "cases", "archive")}
      />
    </div>
  );
}
