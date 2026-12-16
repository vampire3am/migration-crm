import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { can, getCtx } from "@/server/auth";
import { generateTextPdf } from "@/server/pdf";
import { fmtDate, fmtMoney } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const ctx = await getCtx();
  if (!ctx || !can(ctx, "reports", "export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const format = req.nextUrl.searchParams.get("format") || "csv";
  const cases = await db.visaCase.findMany({
    where: { agencyId: ctx.agencyId, archivedAt: null },
    include: { client: { select: { number: true, firstName: true, lastName: true } } },
    orderBy: { createdAt: "desc" },
  });

  if (format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Visa Cases");
    ws.addRow(["Case Number", "Client", "Subclass", "Stage", "Outcome", "Lodged", "Created"]);
    for (const c of cases) {
      ws.addRow([c.number, `${c.client.firstName} ${c.client.lastName}`, c.subclassCode, c.stage, c.outcome || "", fmtDate(c.lodgedAt), fmtDate(c.createdAt)]);
    }
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="migration-crm-report.xlsx"`,
      },
    });
  }

  if (format === "pdf") {
    const lines = cases.map((c) => `${c.number} | ${c.client.firstName} ${c.client.lastName} | Subclass ${c.subclassCode} | ${c.stage} | ${c.outcome || "Active"}`).join("\n");
    const invAgg = await db.invoice.aggregate({ where: { agencyId: ctx.agencyId, NOT: { status: "VOID" } }, _sum: { total: true, paid: true } });
    const body = `Total Active/Logged Cases: ${cases.length}\nTotal Invoiced: ${fmtMoney(invAgg._sum.total ?? 0)}\nTotal Paid: ${fmtMoney(invAgg._sum.paid ?? 0)}\n\n${lines || "No cases recorded."}`;
    const pdf = await generateTextPdf("Migration CRM – Practice Report", `Generated ${new Date().toISOString().slice(0, 10)}`, body);
    return new NextResponse(pdf, {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="migration-crm-report.pdf"` },
    });
  }

  const header = ["Case Number", "Client", "Subclass", "Stage", "Outcome", "Lodged", "Created"];
  const rows = cases.map((c) => [c.number, `${c.client.firstName} ${c.client.lastName}`, c.subclassCode, c.stage, c.outcome || "", fmtDate(c.lodgedAt), fmtDate(c.createdAt)]);
  const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="migration-crm-report.csv"` },
  });
}
