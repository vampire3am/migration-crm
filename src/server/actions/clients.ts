"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { AppError, type ActionResult, safe } from "@/lib/errors";
import { assertCan, requireStaff, scopeWhere } from "@/server/auth";
import { activity, audit, nextNumber } from "@/server/audit";
import { queueEmail } from "@/server/notify";

const clientSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  middleName: z.string().trim().max(100).optional().or(z.literal("")),
  lastName: z.string().trim().min(1).max(100),
  dateOfBirth: z.string().optional().or(z.literal("")),
  gender: z.string().optional().or(z.literal("")),
  maritalStatus: z.string().optional().or(z.literal("")),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  nationality: z.string().trim().max(80).optional().or(z.literal("")),
  countryOfBirth: z.string().trim().max(80).optional().or(z.literal("")),
  inAustralia: z.boolean().optional(),
  currentVisa: z.string().trim().max(60).optional().or(z.literal("")),
  visaConditions: z.string().trim().max(200).optional().or(z.literal("")),
  visaExpiry: z.string().optional().or(z.literal("")),
  assignedAgentId: z.string().optional().or(z.literal("")),
  occupationCode: z.string().trim().max(20).optional().or(z.literal("")),
  internalNotes: z.string().max(4000).optional().or(z.literal("")),
});

const parseDate = (s?: string) => (s ? new Date(`${s}T00:00:00.000Z`) : null);

export async function createClientAction(_: unknown, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "create");
    const raw = Object.fromEntries(fd);
    const d = clientSchema.parse({ ...raw, inAustralia: fd.get("inAustralia") === "on" });
    const client = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ctx.agencyId, "CLIENT", "CL-");
      const created = await tx.client.create({
        data: {
          agencyId: ctx.agencyId,
          number,
          firstName: d.firstName,
          middleName: d.middleName || null,
          lastName: d.lastName,
          dateOfBirth: parseDate(d.dateOfBirth),
          gender: d.gender || null,
          maritalStatus: d.maritalStatus || null,
          email: d.email || null,
          phone: d.phone || null,
          nationality: d.nationality || null,
          countryOfBirth: d.countryOfBirth || null,
          inAustralia: !!d.inAustralia,
          currentVisa: d.currentVisa || null,
          visaConditions: d.visaConditions || null,
          visaExpiry: parseDate(d.visaExpiry),
          assignedAgentId: d.assignedAgentId || ctx.user.id,
          branchId: ctx.user.branchId,
          occupationCode: d.occupationCode || null,
          internalNotes: d.internalNotes || null,
          createdById: ctx.user.id,
        },
      });
      if (created.visaExpiry) {
        await tx.deadline.create({
          data: {
            agencyId: ctx.agencyId, title: `Visa expiry – ${created.firstName} ${created.lastName}`, kind: "VISA_EXPIRY",
            dueDate: created.visaExpiry, clientId: created.id, sourceType: "Client", sourceId: created.id,
            ownerId: created.assignedAgentId, critical: true,
          },
        });
      }
      await activity(ctx, "CLIENT", created.id, "SYSTEM", "Client profile created", undefined, tx);
      await audit(ctx, "CREATE", "Client", created.id, `Created client ${number}`, undefined, tx);
      return created;
    });
    revalidatePath("/clients");
    return { id: client.id };
  });
}

export async function updateClientAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const id = String(fd.get("id") || "");
    const existing = await db.client.findFirst({ where: { id, ...scopeWhere(ctx, "client") } });
    if (!existing) throw new AppError("Client not found.", 404);
    const d = clientSchema.parse({ ...Object.fromEntries(fd), inAustralia: fd.get("inAustralia") === "on" });
    const visaExpiry = parseDate(d.visaExpiry);
    await db.$transaction(async (tx) => {
      await tx.client.update({
        where: { id },
        data: {
          firstName: d.firstName, middleName: d.middleName || null, lastName: d.lastName,
          dateOfBirth: parseDate(d.dateOfBirth), gender: d.gender || null, maritalStatus: d.maritalStatus || null,
          email: d.email || null, phone: d.phone || null, nationality: d.nationality || null,
          countryOfBirth: d.countryOfBirth || null, inAustralia: !!d.inAustralia,
          currentVisa: d.currentVisa || null, visaConditions: d.visaConditions || null, visaExpiry,
          assignedAgentId: d.assignedAgentId || existing.assignedAgentId, occupationCode: d.occupationCode || null,
          internalNotes: d.internalNotes || null, updatedById: ctx.user.id, version: { increment: 1 },
        },
      });
      if (visaExpiry) {
        await tx.deadline.upsert({
          where: { agencyId_sourceType_sourceId_kind: { agencyId: ctx.agencyId, sourceType: "Client", sourceId: id, kind: "VISA_EXPIRY" } },
          update: { dueDate: visaExpiry, title: `Visa expiry – ${d.firstName} ${d.lastName}` },
          create: {
            agencyId: ctx.agencyId, title: `Visa expiry – ${d.firstName} ${d.lastName}`, kind: "VISA_EXPIRY",
            dueDate: visaExpiry, clientId: id, sourceType: "Client", sourceId: id, ownerId: d.assignedAgentId || ctx.user.id, critical: true,
          },
        });
      }
      await audit(ctx, "UPDATE", "Client", id, `Updated client ${existing.number}`, undefined, tx);
    });
    revalidatePath(`/clients/${id}`);
    return "Client updated.";
  });
}

export async function addPassportAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const clientId = String(fd.get("clientId") || "");
    const c = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!c) throw new AppError("Client not found.", 404);
    const number = z.string().trim().min(3).max(40).parse(fd.get("number"));
    const country = z.string().trim().min(2).max(80).parse(fd.get("country"));
    const expiryDate = parseDate(String(fd.get("expiryDate") || ""));
    const issueDate = parseDate(String(fd.get("issueDate") || ""));
    const p = await db.passport.create({ data: { agencyId: ctx.agencyId, clientId, number, country, issueDate, expiryDate } });
    if (expiryDate) {
      await db.deadline.upsert({
        where: { agencyId_sourceType_sourceId_kind: { agencyId: ctx.agencyId, sourceType: "Passport", sourceId: p.id, kind: "PASSPORT_EXPIRY" } },
        update: { dueDate: expiryDate },
        create: { agencyId: ctx.agencyId, title: `Passport expiry – ${c.firstName} ${c.lastName}`, kind: "PASSPORT_EXPIRY", dueDate: expiryDate, clientId, sourceType: "Passport", sourceId: p.id, ownerId: c.assignedAgentId },
      });
    }
    revalidatePath(`/clients/${clientId}`);
    return "Passport added.";
  });
}

export async function addEducationAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const clientId = String(fd.get("clientId") || "");
    const c = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!c) throw new AppError("Client not found.", 404);
    await db.educationRecord.create({
      data: {
        agencyId: ctx.agencyId, clientId,
        qualification: z.string().trim().min(2).parse(fd.get("qualification")),
        level: String(fd.get("level") || "") || null,
        institution: z.string().trim().min(2).parse(fd.get("institution")),
        country: String(fd.get("country") || "") || null,
        startDate: parseDate(String(fd.get("startDate") || "")),
        endDate: parseDate(String(fd.get("endDate") || "")),
        inAustralia: fd.get("inAustralia") === "on",
        regional: fd.get("regional") === "on",
      },
    });
    revalidatePath(`/clients/${clientId}`);
    return "Education record added.";
  });
}

export async function addEmploymentAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const clientId = String(fd.get("clientId") || "");
    const c = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!c) throw new AppError("Client not found.", 404);
    await db.employmentRecord.create({
      data: {
        agencyId: ctx.agencyId, clientId,
        employer: z.string().trim().min(2).parse(fd.get("employer")),
        position: z.string().trim().min(2).parse(fd.get("position")),
        country: String(fd.get("country") || "") || null,
        startDate: parseDate(String(fd.get("startDate") || "")),
        endDate: parseDate(String(fd.get("endDate") || "")),
        hoursPerWeek: fd.get("hoursPerWeek") ? Number(fd.get("hoursPerWeek")) : null,
        inAustralia: fd.get("inAustralia") === "on",
      },
    });
    revalidatePath(`/clients/${clientId}`);
    return "Employment record added.";
  });
}

export async function addEnglishTestAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const clientId = String(fd.get("clientId") || "");
    const c = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!c) throw new AppError("Client not found.", 404);
    const expiryDate = parseDate(String(fd.get("expiryDate") || ""));
    const testType = z.string().trim().min(2).parse(fd.get("testType"));
    const t = await db.englishTest.create({
      data: {
        agencyId: ctx.agencyId, clientId, testType,
        testDate: parseDate(String(fd.get("testDate") || "")), expiryDate,
        reference: String(fd.get("reference") || "") || null,
        listening: fd.get("listening") ? Number(fd.get("listening")) : null,
        reading: fd.get("reading") ? Number(fd.get("reading")) : null,
        writing: fd.get("writing") ? Number(fd.get("writing")) : null,
        speaking: fd.get("speaking") ? Number(fd.get("speaking")) : null,
        overall: fd.get("overall") ? Number(fd.get("overall")) : null,
      },
    });
    if (expiryDate) {
      await db.deadline.create({
        data: { agencyId: ctx.agencyId, title: `${testType} validity – ${c.firstName} ${c.lastName}`, kind: "ENGLISH_TEST", dueDate: expiryDate, clientId, sourceType: "EnglishTest", sourceId: t.id, ownerId: c.assignedAgentId },
      });
    }
    revalidatePath(`/clients/${clientId}`);
    return "English test added.";
  });
}

export async function linkFamilyMemberAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const clientId = String(fd.get("clientId") || "");
    const c = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!c) throw new AppError("Client not found.", 404);
    const relationship = z.enum(["PARTNER", "CHILD", "PARENT", "SIBLING", "OTHER"]).parse(fd.get("relationship"));
    const isDependant = fd.get("isDependant") === "on";
    let relatedId = String(fd.get("relatedId") || "");
    if (!relatedId) {
      // Create a linked Client record for the family member without duplicating if already selected
      const firstName = z.string().trim().min(1).parse(fd.get("firstName"));
      const lastName = z.string().trim().min(1).parse(fd.get("lastName"));
      relatedId = await db.$transaction(async (tx) => {
        const number = await nextNumber(tx, ctx.agencyId, "CLIENT", "CL-");
        const rel = await tx.client.create({
          data: {
            agencyId: ctx.agencyId, number, firstName, lastName,
            dateOfBirth: parseDate(String(fd.get("dateOfBirth") || "")),
            nationality: String(fd.get("nationality") || "") || c.nationality,
            assignedAgentId: c.assignedAgentId, branchId: c.branchId, createdById: ctx.user.id,
          },
        });
        return rel.id;
      });
    }
    if (relatedId === clientId) throw new AppError("Cannot link a client to themselves.");
    await db.familyRelationship.create({ data: { agencyId: ctx.agencyId, clientId, relatedId, relationship, isDependant } });
    revalidatePath(`/clients/${clientId}`);
    revalidatePath("/family");
    return "Family member linked.";
  });
}

export async function inviteClientPortalAction(clientId: string): Promise<ActionResult<{ inviteUrl: string }>> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    assertCan(ctx, "staff", "view"); // or clients edit
    const client = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!client) throw new AppError("Client not found.", 404);
    if (!client.email) throw new AppError("Client must have an email address before inviting to the portal.");

    const existing = await db.user.findUnique({ where: { email: client.email } });
    if (existing && existing.clientId !== client.id) throw new AppError("A user account with this email already exists.");

    const token = randomToken();
    await db.$transaction(async (tx) => {
      const user = existing ?? await tx.user.create({
        data: {
          agencyId: ctx.agencyId, email: client.email!, name: `${client.firstName} ${client.lastName}`,
          role: "CLIENT", status: "INVITED", clientId: client.id,
        },
      });
      await tx.authToken.create({
        data: { type: "INVITE", tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 7 * 86400_000) },
      });
      await audit(ctx, "PORTAL_INVITE", "Client", client.id, `Invited ${client.email} to client portal`, undefined, tx);
    });

    const inviteUrl = `${process.env.APP_URL || "http://localhost:3100"}/reset-password?token=${token}`;
    await queueEmail(ctx.agencyId, client.email, "Your Client Portal Invitation", `Hello ${client.firstName},\n\nYou have been invited to access the Client Portal.\n\nSet your password here (valid 7 days): ${inviteUrl}`, { clientId: client.id, createdById: ctx.user.id, draft: true });
    revalidatePath(`/clients/${clientId}`);
    return { inviteUrl };
  });
}

export async function addClientNoteAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("clients", "edit");
    const clientId = String(fd.get("clientId") || "");
    const c = await db.client.findFirst({ where: { id: clientId, ...scopeWhere(ctx, "client") } });
    if (!c) throw new AppError("Client not found.", 404);
    await activity(ctx, "CLIENT", clientId, String(fd.get("kind") || "NOTE"), String(fd.get("subject") || "Note"), String(fd.get("body") || ""));
    revalidatePath(`/clients/${clientId}`);
    return "Activity recorded.";
  });
}
