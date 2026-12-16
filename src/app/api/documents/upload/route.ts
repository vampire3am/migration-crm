import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { can, getCtx } from "@/server/auth";
import { audit } from "@/server/audit";
import { savePrivateFile } from "@/server/storage";

export async function POST(req: NextRequest) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });

    const documentId = String(fd.get("documentId") || "");
    const clientId = String(fd.get("clientId") || "") || null;
    const caseId = String(fd.get("caseId") || "") || null;
    const name = String(fd.get("name") || file.name).trim();
    const category = String(fd.get("category") || "General").trim();

    if (ctx.role === "CLIENT") {
      // Client can only upload to their own requested/required documents or their own profile
      if (documentId) {
        const doc = await db.document.findFirst({ where: { id: documentId, agencyId: ctx.agencyId, clientId: ctx.user.clientId! } });
        if (!doc) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      } else if (clientId && clientId !== ctx.user.clientId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else if (!can(ctx, "documents", "create") && !can(ctx, "documents", "edit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const stored = await savePrivateFile(ctx.agencyId, file);

    const result = await db.$transaction(async (tx) => {
      let doc = documentId ? await tx.document.findFirst({ where: { id: documentId, agencyId: ctx.agencyId } }) : null;
      if (!doc) {
        doc = await tx.document.create({
          data: {
            agencyId: ctx.agencyId,
            clientId: ctx.role === "CLIENT" ? ctx.user.clientId : clientId,
            caseId,
            name,
            category,
            status: "UPLOADED",
            createdById: ctx.user.id,
          },
        });
      }
      const prevCount = await tx.documentVersion.count({ where: { documentId: doc.id } });
      const ver = await tx.documentVersion.create({
        data: { documentId: doc.id, versionNo: prevCount + 1, ...stored, uploadedById: ctx.user.id },
      });
      await tx.document.update({
        where: { id: doc.id },
        data: { currentVersionId: ver.id, status: "UPLOADED", rejectionReason: null, version: { increment: 1 } },
      });
      await audit(ctx, "UPLOAD_DOCUMENT", "Document", doc.id, `Uploaded ${stored.originalName} (v${ver.versionNo})`, undefined, tx);
      return { documentId: doc.id, versionId: ver.id };
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Upload failed" }, { status: 400 });
  }
}
