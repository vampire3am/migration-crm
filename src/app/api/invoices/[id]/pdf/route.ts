import { NextRequest, NextResponse } from "next/server";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { can, getCtx } from "@/server/auth";
import { generateInvoicePdf } from "@/server/pdf";
import { fmtDate } from "@/lib/utils";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const inv = await db.invoice.findFirst({ where: { id, agencyId: ctx.agencyId }, include: { items: { orderBy: { position: "asc" } } } });
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (ctx.role === "CLIENT") {
    if (inv.clientId !== ctx.user.clientId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  } else if (!can(ctx, "finance", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [agency, client] = await Promise.all([
    db.agency.findUniqueOrThrow({ where: { id: ctx.agencyId } }),
    db.client.findUniqueOrThrow({ where: { id: inv.clientId } }),
  ]);

  const balance = new Decimal(inv.total.toString()).minus(inv.paid.toString()).minus(inv.credited.toString());
  const pdf = await generateInvoicePdf({
    agencyName: agency.name,
    agencyAbn: agency.abn,
    agencyAddress: agency.address,
    paymentInstructions: agency.paymentInstructions,
    invoiceNumber: inv.number,
    status: inv.status,
    issueDate: fmtDate(inv.issueDate),
    dueDate: fmtDate(inv.dueDate),
    clientName: `${client.firstName} ${client.lastName}`,
    clientEmail: client.email,
    currency: inv.currency,
    items: inv.items.map((it) => ({
      description: it.description,
      category: it.category,
      quantity: String(it.quantity),
      unitPrice: String(it.unitPrice),
      amount: String(it.amount),
    })),
    subtotal: String(inv.subtotal),
    tax: String(inv.tax),
    discount: String(inv.discount),
    total: String(inv.total),
    paid: String(inv.paid),
    balance: Decimal.max(0, balance).toFixed(2),
  });

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${inv.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
