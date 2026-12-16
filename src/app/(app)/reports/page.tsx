import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtMoney } from "@/lib/utils";

export default async function ReportsPage() {
  const ctx = await requireStaff("reports");

  const [
    totalLeads, convertedLeads, totalClients, casesBySubclass, casesByOutcome,
    missingDocs, invoices, payments, expenses, staffCases,
  ] = await Promise.all([
    db.lead.count({ where: { agencyId: ctx.agencyId, archivedAt: null } }),
    db.lead.count({ where: { agencyId: ctx.agencyId, NOT: { convertedClientId: null } } }),
    db.client.count({ where: { agencyId: ctx.agencyId, archivedAt: null } }),
    db.visaCase.groupBy({ by: ["subclassCode"], where: { agencyId: ctx.agencyId, archivedAt: null }, _count: true, orderBy: { _count: { subclassCode: "desc" } } }),
    db.visaCase.groupBy({ by: ["outcome"], where: { agencyId: ctx.agencyId, archivedAt: null }, _count: true }),
    db.document.count({ where: { agencyId: ctx.agencyId, archivedAt: null, status: { in: ["REQUIRED", "REQUESTED", "REJECTED"] } } }),
    db.invoice.findMany({ where: { agencyId: ctx.agencyId, NOT: { status: "VOID" } }, select: { total: true, paid: true, credited: true } }),
    db.payment.aggregate({ where: { agencyId: ctx.agencyId, status: "CONFIRMED", toClientFunds: false }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { agencyId: ctx.agencyId }, _sum: { amount: true } }),
    db.visaCase.groupBy({ by: ["agentId"], where: { agencyId: ctx.agencyId, archivedAt: null, outcome: null }, _count: true }),
  ]);

  const staff = await db.user.findMany({ where: { agencyId: ctx.agencyId }, select: { id: true, name: true } });
  const staffMap = Object.fromEntries(staff.map((s) => [s.id, s.name]));

  const conversionRate = totalLeads > 0 ? ((convertedLeads / totalLeads) * 100).toFixed(1) : "0.0";
  const invoiced = invoices.reduce((s, i) => s + Number(i.total), 0);
  const outstanding = invoices.reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paid) - Number(i.credited)), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time database aggregates with CSV, Excel (XLSX), and PDF export"
        actions={
          can(ctx, "reports", "export") && (
            <div className="flex gap-2">
              <a href="/api/reports/export?format=csv" className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Export CSV</a>
              <a href="/api/reports/export?format=xlsx" className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Export XLSX</a>
              <a href="/api/reports/export?format=pdf" className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-white">Export PDF</a>
            </div>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4"><p className="text-[12px] text-muted">Lead Conversion Rate</p><p className="mt-1 text-[20px] font-semibold">{conversionRate}%</p><p className="text-[11px] text-muted">{convertedLeads} of {totalLeads} leads</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Active Clients</p><p className="mt-1 text-[20px] font-semibold">{totalClients}</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Missing / Rejected Docs</p><p className="mt-1 text-[20px] font-semibold text-warning">{missingDocs}</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Collected vs Outstanding</p><p className="mt-1 text-[16px] font-semibold text-success">{fmtMoney(payments._sum.amount ?? 0)}</p><p className="text-[12px] text-warning">Out: {fmtMoney(outstanding)} / Inv: {fmtMoney(invoiced)}</p></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <h2 className="mb-3">Cases by Subclass</h2>
          {casesBySubclass.length === 0 ? <p className="text-[13px] text-muted">No cases yet.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {casesBySubclass.map((c) => (
                <div key={c.subclassCode} className="flex justify-between py-1.5"><span>Subclass {c.subclassCode}</span><Badge>{c._count}</Badge></div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-3">Visa Outcomes</h2>
          {casesByOutcome.length === 0 ? <p className="text-[13px] text-muted">No cases yet.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {casesByOutcome.map((o) => (
                <div key={o.outcome || "ACTIVE"} className="flex justify-between py-1.5"><span>{o.outcome || "In Progress"}</span><Badge>{o._count}</Badge></div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-3">Agent Active Workload</h2>
          {staffCases.length === 0 ? <p className="text-[13px] text-muted">No active cases.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {staffCases.map((s) => (
                <div key={s.agentId || "none"} className="flex justify-between py-1.5"><span>{s.agentId ? staffMap[s.agentId] || "Staff" : "Unassigned"}</span><Badge>{s._count} cases</Badge></div>
              ))}
            </div>
          )}
          <div className="mt-4 border-t border-border pt-3 text-[12px] text-muted">
            Total Recorded Expenses: {fmtMoney(expenses._sum.amount ?? 0)}
          </div>
        </Card>
      </div>
    </div>
  );
}
