"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, type ActionResult, safe } from "@/lib/errors";
import { assertCan, requireStaff, scopeWhere } from "@/server/auth";
import { activity, audit, nextNumber } from "@/server/audit";
import { notify } from "@/server/notify";

const leadSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().max(100).optional().or(z.literal("")),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  nationality: z.string().trim().max(80).optional().or(z.literal("")),
  countryOfResidence: z.string().trim().max(80).optional().or(z.literal("")),
  source: z.string().trim().min(1).max(60).default("Walk-in"),
  stage: z.string().trim().min(1).max(60).default("New Enquiry"),
  interestedVisa: z.string().trim().max(40).optional().or(z.literal("")),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
  assignedToId: z.string().optional().or(z.literal("")),
  referralPartnerId: z.string().optional().or(z.literal("")),
  nextFollowUpAt: z.string().optional().or(z.literal("")),
  tags: z.string().optional().or(z.literal("")),
  lostReason: z.string().optional().or(z.literal("")),
});

function scoreLead(d: z.infer<typeof leadSchema>) {
  let s = 10;
  if (d.email) s += 15;
  if (d.phone) s += 15;
  if (d.interestedVisa) s += 20;
  if (d.nationality) s += 10;
  if (d.message && d.message.length > 20) s += 10;
  if (d.referralPartnerId) s += 20;
  return Math.min(100, s);
}

export async function createLeadAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("leads", "create");
    const d = leadSchema.parse(Object.fromEntries(fd));

    // Duplicate detection by email or phone within agency
    if (d.email || d.phone) {
      const orConds = [];
      if (d.email) orConds.push({ email: d.email });
      if (d.phone) orConds.push({ phone: d.phone });
      const dup = await db.lead.findFirst({ where: { agencyId: ctx.agencyId, archivedAt: null, OR: orConds } });
      if (dup && fd.get("allowDuplicate") !== "1") {
        throw new AppError(`Possible duplicate lead (${dup.number}: ${dup.firstName} ${dup.lastName || ""}). Tick "Allow duplicate" to create anyway.`);
      }
    }

    const lead = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ctx.agencyId, "LEAD", "LD-");
      const created = await tx.lead.create({
        data: {
          agencyId: ctx.agencyId,
          number,
          firstName: d.firstName,
          lastName: d.lastName || null,
          email: d.email || null,
          phone: d.phone || null,
          nationality: d.nationality || null,
          countryOfResidence: d.countryOfResidence || null,
          source: d.source,
          stage: d.stage,
          interestedVisa: d.interestedVisa || null,
          message: d.message || null,
          score: scoreLead(d),
          tags: d.tags ? d.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
          assignedToId: d.assignedToId || ctx.user.id,
          branchId: ctx.user.branchId,
          referralPartnerId: d.referralPartnerId || null,
          nextFollowUpAt: d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null,
          createdById: ctx.user.id,
        },
      });
      await activity(ctx, "LEAD", created.id, "SYSTEM", "Lead created", `Source: ${d.source}`, tx);
      await audit(ctx, "CREATE", "Lead", created.id, `Created lead ${number}`, undefined, tx);
      return created;
    });

    if (lead.assignedToId && lead.assignedToId !== ctx.user.id) {
      await notify([lead.assignedToId], ctx.agencyId, "New lead assigned", `${lead.firstName} ${lead.lastName || ""} (${lead.number})`, "/leads");
    }
    revalidatePath("/leads");
    return "Lead created.";
  });
}

export async function updateLeadStageAction(leadId: string, stage: string, lostReason?: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("leads", "edit");
    const existing = await db.lead.findFirst({ where: { id: leadId, ...scopeWhere(ctx, "lead") } });
    if (!existing) throw new AppError("Lead not found.", 404);
    await db.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id: leadId },
        data: { stage, lostReason: stage === "Lost" ? (lostReason || existing.lostReason || "Not specified") : null, updatedById: ctx.user.id },
      });
      await activity(ctx, "LEAD", leadId, "STAGE", `Stage changed: ${existing.stage} → ${stage}`, lostReason, tx);
      await audit(ctx, "UPDATE_STAGE", "Lead", leadId, `${existing.stage} → ${stage}`, undefined, tx);
    });
    revalidatePath("/leads");
    return "Stage updated.";
  });
}

export async function addLeadActivityAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("leads", "edit");
    const leadId = String(fd.get("leadId") || "");
    const kind = String(fd.get("kind") || "NOTE");
    const subject = String(fd.get("subject") || kind).trim();
    const body = String(fd.get("body") || "").trim();
    const lead = await db.lead.findFirst({ where: { id: leadId, ...scopeWhere(ctx, "lead") } });
    if (!lead) throw new AppError("Lead not found.", 404);
    await activity(ctx, "LEAD", leadId, kind, subject, body);
    revalidatePath("/leads");
    return "Activity logged.";
  });
}

export async function convertLeadToClientAction(leadId: string): Promise<ActionResult<{ clientId: string }>> {
  return safe(async () => {
    const ctx = await requireStaff("leads", "edit");
    assertCan(ctx, "clients", "create");
    const lead = await db.lead.findFirst({ where: { id: leadId, ...scopeWhere(ctx, "lead") } });
    if (!lead) throw new AppError("Lead not found.", 404);
    if (lead.convertedClientId) return { clientId: lead.convertedClientId };

    const client = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ctx.agencyId, "CLIENT", "CL-");
      const created = await tx.client.create({
        data: {
          agencyId: ctx.agencyId,
          number,
          firstName: lead.firstName,
          lastName: lead.lastName || "-",
          email: lead.email,
          phone: lead.phone,
          nationality: lead.nationality,
          assignedAgentId: lead.assignedToId || ctx.user.id,
          branchId: lead.branchId || ctx.user.branchId,
          referralSource: lead.source,
          referralPartnerId: lead.referralPartnerId,
          tags: lead.tags,
          internalNotes: lead.message ? `From lead ${lead.number}: ${lead.message}` : null,
          createdById: ctx.user.id,
        },
      });
      // Copy lead activity history onto the new client so nothing is lost
      const priorActivities = await tx.activity.findMany({ where: { agencyId: ctx.agencyId, entityType: "LEAD", entityId: lead.id } });
      if (priorActivities.length > 0) {
        await tx.activity.createMany({
          data: priorActivities.map((a) => ({
            agencyId: ctx.agencyId,
            entityType: "CLIENT",
            entityId: created.id,
            kind: a.kind,
            subject: `[Lead ${lead.number}] ${a.subject || ""}`,
            body: a.body,
            internal: a.internal,
            createdById: a.createdById,
            createdAt: a.createdAt,
          })),
        });
      }
      await tx.lead.update({
        where: { id: lead.id },
        data: { stage: "Converted", convertedClientId: created.id, convertedAt: new Date(), updatedById: ctx.user.id },
      });
      // Re-link any tasks/appointments/quotations from lead to client
      await tx.task.updateMany({ where: { agencyId: ctx.agencyId, leadId: lead.id }, data: { clientId: created.id } });
      await tx.appointment.updateMany({ where: { agencyId: ctx.agencyId, leadId: lead.id }, data: { clientId: created.id } });
      await tx.quotation.updateMany({ where: { agencyId: ctx.agencyId, leadId: lead.id }, data: { clientId: created.id } });
      await activity(ctx, "CLIENT", created.id, "SYSTEM", "Converted from lead", `Lead ${lead.number} converted`, tx);
      await audit(ctx, "CONVERT_LEAD", "Client", created.id, `Converted lead ${lead.number} to client ${number}`, undefined, tx);
      return created;
    });

    revalidatePath("/leads");
    revalidatePath("/clients");
    return { clientId: client.id };
  });
}

export async function archiveLeadAction(leadId: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("leads", "archive");
    const lead = await db.lead.findFirst({ where: { id: leadId, ...scopeWhere(ctx, "lead") } });
    if (!lead) throw new AppError("Lead not found.", 404);
    await db.lead.update({ where: { id: leadId }, data: { archivedAt: new Date() } });
    await audit(ctx, "ARCHIVE", "Lead", leadId, `Archived lead ${lead.number}`);
    revalidatePath("/leads");
    return "Lead archived.";
  });
}
