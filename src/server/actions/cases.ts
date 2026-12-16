"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, type ActionResult, safe } from "@/lib/errors";
import { assertCan, can, requireStaff, scopeWhere } from "@/server/auth";
import { activity, audit, nextNumber } from "@/server/audit";
import { notify } from "@/server/notify";

const caseSchema = z.object({
  clientId: z.string().min(1),
  subclassCode: z.string().min(1),
  stream: z.string().optional().or(z.literal("")),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  agentId: z.string().optional().or(z.literal("")),
  caseOfficerId: z.string().optional().or(z.literal("")),
  notes: z.string().max(4000).optional().or(z.literal("")),
});

export async function createCaseAction(_: unknown, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return safe(async () => {
    const ctx = await requireStaff("cases", "create");
    const d = caseSchema.parse(Object.fromEntries(fd));
    const client = await db.client.findFirst({ where: { id: d.clientId, ...scopeWhere(ctx, "client") } });
    if (!client) throw new AppError("Client not found.", 404);

    const wf = await db.workflow.findFirst({ where: { agencyId: ctx.agencyId, isDefault: true }, include: { stages: { orderBy: { position: "asc" } } } });
    const firstStage = wf?.stages[0]?.name || "Onboarding";

    const visaCase = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ctx.agencyId, "CASE", "VC-");
      const created = await tx.visaCase.create({
        data: {
          agencyId: ctx.agencyId,
          number,
          clientId: client.id,
          subclassCode: d.subclassCode,
          stream: d.stream || null,
          workflowId: wf?.id || null,
          stage: firstStage,
          priority: d.priority,
          agentId: d.agentId || client.assignedAgentId || ctx.user.id,
          caseOfficerId: d.caseOfficerId || null,
          branchId: client.branchId || ctx.user.branchId,
          notes: d.notes || null,
          createdById: ctx.user.id,
        },
      });
      await tx.caseStageHistory.create({ data: { caseId: created.id, toStage: firstStage, changedById: ctx.user.id } });
      await activity(ctx, "CASE", created.id, "SYSTEM", `Case ${number} created (Subclass ${d.subclassCode})`, undefined, tx);
      await audit(ctx, "CREATE", "VisaCase", created.id, `Created case ${number} for ${client.number}`, undefined, tx);
      return created;
    });

    revalidatePath("/cases");
    revalidatePath(`/clients/${client.id}`);
    return { id: visaCase.id };
  });
}

export async function transitionCaseStageAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("cases", "edit");
    const caseId = String(fd.get("caseId") || "");
    const toStage = String(fd.get("toStage") || "");
    const note = String(fd.get("note") || "").trim();
    const lodgementEvidence = String(fd.get("lodgementEvidence") || "").trim();
    const trn = String(fd.get("trn") || "").trim();

    const c = await db.visaCase.findFirst({ where: { id: caseId, ...scopeWhere(ctx, "case") } });
    if (!c) throw new AppError("Case not found.", 404);
    if (c.stage === toStage) return "Stage unchanged.";

    const stageDef = c.workflowId
      ? await db.workflowStage.findUnique({ where: { workflowId_name: { workflowId: c.workflowId, name: toStage } } })
      : null;

    if (stageDef?.requiresApproval && !can(ctx, "cases", "approve")) {
      throw new AppError(`Moving to "${toStage}" requires approval permission (Registered Agent / Director / Admin).`, 403);
    }
    if (stageDef?.requiresDocsVerified) {
      const unverified = await db.document.count({
        where: { agencyId: ctx.agencyId, caseId: c.id, required: true, archivedAt: null, NOT: { status: "VERIFIED" } },
      });
      if (unverified > 0) {
        throw new AppError(`${unverified} required document(s) are not yet verified. Verify required documents before "${toStage}".`);
      }
    }
    if (toStage === "Lodged" && !lodgementEvidence && !c.lodgementEvidence) {
      throw new AppError("Government lodgement must be verified externally. Enter lodgement confirmation/TRN or evidence reference.");
    }

    await db.$transaction(async (tx) => {
      await tx.visaCase.update({
        where: { id: c.id },
        data: {
          stage: toStage,
          ...(toStage === "Lodged"
            ? { lodgedAt: c.lodgedAt || new Date(), lodgementVerifiedById: ctx.user.id, lodgementEvidence: lodgementEvidence || c.lodgementEvidence, trn: trn || c.trn }
            : {}),
          updatedById: ctx.user.id,
          version: { increment: 1 },
        },
      });
      await tx.caseStageHistory.create({
        data: { caseId: c.id, fromStage: c.stage, toStage, note: note || null, approvedById: stageDef?.requiresApproval ? ctx.user.id : null, changedById: ctx.user.id },
      });
      if (stageDef?.autoTasks?.length) {
        await tx.task.createMany({
          data: stageDef.autoTasks.map((title) => ({
            agencyId: ctx.agencyId, title, caseId: c.id, clientId: c.clientId, assigneeId: c.caseOfficerId || c.agentId || ctx.user.id, source: "WORKFLOW", createdById: ctx.user.id,
          })),
        });
      }
      await activity(ctx, "CASE", c.id, "STAGE", `${c.stage} → ${toStage}`, note || undefined, tx);
      await audit(ctx, "STAGE_CHANGE", "VisaCase", c.id, `${c.number}: ${c.stage} → ${toStage}`, undefined, tx);
    });

    if (c.agentId && c.agentId !== ctx.user.id) {
      await notify([c.agentId], ctx.agencyId, `Case ${c.number} moved to ${toStage}`, note || undefined, `/cases/${c.id}`);
    }
    revalidatePath(`/cases/${c.id}`);
    revalidatePath("/cases");
    return `Case moved to ${toStage}.`;
  });
}

export async function recordDecisionAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("cases", "approve");
    const caseId = String(fd.get("caseId") || "");
    const outcome = z.enum(["GRANTED", "REFUSED", "WITHDRAWN"]).parse(fd.get("outcome"));
    const decisionDate = new Date(`${String(fd.get("decisionDate"))}T00:00:00.000Z`);
    const grantNumber = String(fd.get("grantNumber") || "").trim();
    const details = String(fd.get("details") || "").trim();
    const reviewDeadlineStr = String(fd.get("reviewDeadline") || "");
    const reviewDeadline = reviewDeadlineStr ? new Date(`${reviewDeadlineStr}T00:00:00.000Z`) : null;

    const c = await db.visaCase.findFirst({ where: { id: caseId, ...scopeWhere(ctx, "case") } });
    if (!c) throw new AppError("Case not found.", 404);

    const stage = outcome === "GRANTED" ? "Granted" : outcome === "REFUSED" ? "Refused" : "Withdrawn";
    await db.$transaction(async (tx) => {
      await tx.visaCase.update({
        where: { id: c.id },
        data: {
          outcome, stage, decisionDate,
          grantNumber: outcome === "GRANTED" ? grantNumber || null : null,
          grantDetails: outcome === "GRANTED" ? details || null : null,
          refusalDetails: outcome === "REFUSED" ? details || null : null,
          reviewDeadline,
          updatedById: ctx.user.id,
        },
      });
      await tx.caseStageHistory.create({ data: { caseId: c.id, fromStage: c.stage, toStage: stage, note: details || outcome, approvedById: ctx.user.id, changedById: ctx.user.id } });
      if (reviewDeadline && outcome === "REFUSED") {
        await tx.deadline.create({
          data: {
            agencyId: ctx.agencyId, title: `ART/Review deadline – ${c.number}`, kind: "REVIEW", dueDate: reviewDeadline,
            clientId: c.clientId, caseId: c.id, sourceType: "VisaCase", sourceId: c.id, ownerId: c.agentId, critical: true,
          },
        });
      }
      await audit(ctx, "DECISION", "VisaCase", c.id, `${c.number}: ${outcome}`, undefined, tx);
    });
    revalidatePath(`/cases/${c.id}`);
    revalidatePath("/cases");
    return `Decision (${outcome}) recorded.`;
  });
}

export async function generateChecklistAction(caseId: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("cases", "edit");
    const c = await db.visaCase.findFirst({ where: { id: caseId, ...scopeWhere(ctx, "case") }, include: { client: true } });
    if (!c) throw new AppError("Case not found.", 404);

    const templates = await db.checklistTemplate.findMany({
      where: { agencyId: ctx.agencyId, OR: [{ subclassCode: null }, { subclassCode: c.subclassCode }], appliesTo: "PRIMARY" },
      include: { items: { orderBy: { position: "asc" } } },
    });
    const existingDocs = await db.document.findMany({ where: { agencyId: ctx.agencyId, caseId: c.id, archivedAt: null }, select: { name: true } });
    const existingSet = new Set(existingDocs.map((d) => d.name.toLowerCase()));

    const toCreate: { agencyId: string; clientId: string; caseId: string; name: string; category: string; required: boolean; status: "REQUIRED"; createdById: string }[] = [];
    for (const tpl of templates) {
      for (const item of tpl.items) {
        if (item.condition === "inAustralia" && !c.client.inAustralia) continue;
        if (item.condition === "hasPartner" && !["Married", "De facto"].includes(c.client.maritalStatus || "")) continue;
        if (existingSet.has(item.name.toLowerCase())) continue;
        existingSet.add(item.name.toLowerCase());
        toCreate.push({
          agencyId: ctx.agencyId, clientId: c.clientId, caseId: c.id, name: item.name, category: item.category,
          required: item.required, status: "REQUIRED", createdById: ctx.user.id,
        });
      }
    }
    if (toCreate.length > 0) await db.document.createMany({ data: toCreate });
    await audit(ctx, "GENERATE_CHECKLIST", "VisaCase", c.id, `Added ${toCreate.length} checklist documents`);
    revalidatePath(`/cases/${c.id}`);
    revalidatePath("/documents");
    return `Generated ${toCreate.length} checklist item(s).`;
  });
}

export async function addCorrespondenceAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("cases", "edit");
    const caseId = String(fd.get("caseId") || "");
    const c = await db.visaCase.findFirst({ where: { id: caseId, ...scopeWhere(ctx, "case") } });
    if (!c) throw new AppError("Case not found.", 404);
    const subject = z.string().trim().min(2).parse(fd.get("subject"));
    const kind = String(fd.get("kind") || "RFI");
    const receivedAt = new Date(`${String(fd.get("receivedAt"))}T00:00:00.000Z`);
    const dueStr = String(fd.get("dueDate") || "");
    const dueDate = dueStr ? new Date(`${dueStr}T00:00:00.000Z`) : null;
    const corr = await db.caseCorrespondence.create({
      data: { agencyId: ctx.agencyId, caseId, kind, subject, receivedAt, dueDate, notes: String(fd.get("notes") || "") || null },
    });
    if (dueDate) {
      await db.deadline.create({
        data: {
          agencyId: ctx.agencyId, title: `${kind}: ${subject} (${c.number})`, kind: "GOV_REQUEST", dueDate,
          clientId: c.clientId, caseId: c.id, sourceType: "CaseCorrespondence", sourceId: corr.id, ownerId: c.agentId, critical: true,
        },
      });
    }
    revalidatePath(`/cases/${caseId}`);
    return "Government correspondence recorded.";
  });
}

export async function archiveCaseAction(caseId: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("cases", "archive");
    const c = await db.visaCase.findFirst({ where: { id: caseId, ...scopeWhere(ctx, "case") } });
    if (!c) throw new AppError("Case not found.", 404);
    await db.visaCase.update({ where: { id: caseId }, data: { archivedAt: new Date(), stage: "Closed", closureReason: "Archived" } });
    await audit(ctx, "ARCHIVE", "VisaCase", caseId, `Archived case ${c.number}`);
    revalidatePath("/cases");
    revalidatePath(`/cases/${caseId}`);
    return "Case archived.";
  });
}
