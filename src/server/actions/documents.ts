"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { AppError, type ActionResult, safe } from "@/lib/errors";
import { requireStaff } from "@/server/auth";
import { audit } from "@/server/audit";
import { readPrivateFile } from "@/server/storage";

export async function createDocumentRequestAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("documents", "create");
    const name = String(fd.get("name") || "").trim();
    if (!name) throw new AppError("Document name is required.");
    const expiryStr = String(fd.get("expiryDate") || "");
    await db.document.create({
      data: {
        agencyId: ctx.agencyId,
        clientId: String(fd.get("clientId") || "") || null,
        caseId: String(fd.get("caseId") || "") || null,
        name,
        category: String(fd.get("category") || "General"),
        status: "REQUESTED",
        required: fd.get("required") === "on",
        expiryDate: expiryStr ? new Date(`${expiryStr}T00:00:00.000Z`) : null,
        requestedAt: new Date(),
        createdById: ctx.user.id,
      },
    });
    revalidatePath("/documents");
    return "Document request created.";
  });
}

export async function verifyDocumentAction(id: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("documents", "approve");
    const doc = await db.document.findFirst({ where: { id, agencyId: ctx.agencyId } });
    if (!doc) throw new AppError("Document not found.", 404);
    await db.document.update({
      where: { id },
      data: { status: "VERIFIED", verifiedById: ctx.user.id, verifiedAt: new Date(), rejectionReason: null },
    });
    await audit(ctx, "VERIFY_DOCUMENT", "Document", id, `Verified ${doc.name}`);
    revalidatePath("/documents");
    if (doc.caseId) revalidatePath(`/cases/${doc.caseId}`);
    return "Document verified.";
  });
}

export async function rejectDocumentAction(id: string, reason: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("documents", "approve");
    const doc = await db.document.findFirst({ where: { id, agencyId: ctx.agencyId } });
    if (!doc) throw new AppError("Document not found.", 404);
    await db.document.update({
      where: { id },
      data: { status: "REJECTED", rejectionReason: reason || "Please re-upload a clearer copy." },
    });
    await audit(ctx, "REJECT_DOCUMENT", "Document", id, `Rejected ${doc.name}: ${reason}`);
    revalidatePath("/documents");
    return "Document rejected.";
  });
}

export async function archiveDocumentAction(id: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("documents", "archive");
    await db.document.updateMany({ where: { id, agencyId: ctx.agencyId }, data: { archivedAt: new Date(), status: "ARCHIVED" } });
    revalidatePath("/documents");
    return "Document archived.";
  });
}

export async function runOcrAction(id: string): Promise<ActionResult<{ text: string }>> {
  return safe(async () => {
    const ctx = await requireStaff("documents", "edit");
    const doc = await db.document.findFirst({
      where: { id, agencyId: ctx.agencyId },
      include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } },
    });
    if (!doc || !doc.versions[0]) throw new AppError("No uploaded file to run OCR on.");
    const ver = doc.versions[0];
    if (!ver.mimeType.startsWith("image/")) {
      throw new AppError("Built-in Tesseract OCR supports PNG/JPEG/WEBP images. Upload an image scan or review PDF directly.");
    }
    const buf = await readPrivateFile(ver.storageKey, ver.content);
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    try {
      const { data } = await worker.recognize(buf);
      const text = data.text.trim().slice(0, 10000);
      await db.document.update({ where: { id: doc.id }, data: { ocrText: text } });
      revalidatePath("/documents");
      return { text };
    } finally {
      await worker.terminate();
    }
  });
}
