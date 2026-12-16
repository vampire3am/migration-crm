import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { can, getCtx } from "@/server/auth";
import { generateTextPdf } from "@/server/pdf";
import { fmtDateTime } from "@/lib/utils";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const ag = await db.agreement.findFirst({ where: { id, agencyId: ctx.agencyId } });
  if (!ag) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ctx.role === "CLIENT") {
    if (ag.clientId !== ctx.user.clientId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  } else if (!can(ctx, "agreements", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const footer = ag.acceptedAt
    ? `Accepted by ${ag.acceptedName || "Client"} on ${fmtDateTime(ag.acceptedAt)} (IP: ${ag.acceptedIp || "local"})`
    : `Status: ${ag.status}`;
  const pdf = await generateTextPdf(ag.title, `Agreement ${ag.number} · Version ${ag.version}`, ag.body, footer);

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${ag.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
