import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { can, getCtx } from "@/server/auth";
import { audit } from "@/server/audit";
import { readPrivateFile } from "@/server/storage";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const doc = await db.document.findFirst({
    where: { id, agencyId: ctx.agencyId },
    include: { versions: { orderBy: { versionNo: "desc" } } },
  });
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (ctx.role === "CLIENT") {
    if (doc.clientId !== ctx.user.clientId || !doc.visibleToClient) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (!can(ctx, "documents", "download") && !can(ctx, "documents", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const versionId = req.nextUrl.searchParams.get("versionId");
  const ver = (versionId ? doc.versions.find((v) => v.id === versionId) : doc.versions[0]) || null;
  if (!ver) return NextResponse.json({ error: "No file uploaded for this document" }, { status: 404 });

  const buf = await readPrivateFile(ver.storageKey, ver.content);
  await audit(ctx, "DOWNLOAD_DOCUMENT", "Document", doc.id, `Downloaded ${ver.originalName} (v${ver.versionNo})`);

  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const disp = inline && (ver.mimeType === "application/pdf" || ver.mimeType.startsWith("image/")) ? "inline" : "attachment";

  return new NextResponse(buf, {
    headers: {
      "Content-Type": ver.mimeType,
      "Content-Disposition": `${disp}; filename="${ver.originalName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
