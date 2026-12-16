import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireStaff, scopeWhere } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtMoney, statusTone } from "@/lib/utils";
import { BreakdownChart, TrendBarChart } from "./charts";

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ branch?: string; agent?: string; days?: string }>;
}) {
  const ctx = await requireStaff("dashboard");
  const sp = await searchParams;
  const days = Math.min(365, Math.max(7, Number(sp.days || 30)));
  const now = new Date();
  const since = new Date(now.getTime() - days * 86400_000);
  const in30Days = new Date(now.getTime() + 30 * 86400_000);
  const in7Days = new Date(now.getTime() + 7 * 86400_000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayEnd = new Date(todayStart.getTime() + 86400_000);

  const branchFilter = sp.branch ? { branchId: sp.branch } : {};
  const agentCaseFilter = sp.agent ? { agentId: sp.agent } : {};
  const agentClientFilter = sp.agent ? { assignedAgentId: sp.agent } : {};
  const agentLeadFilter = sp.agent ? { assignedToId: sp.agent } : {};

  const clientWhere = { ...scopeWhere(ctx, "client"), archivedAt: null, ...branchFilter, ...agentClientFilter };
  const leadWhere = { ...scopeWhere(ctx, "lead"), archivedAt: null, ...branchFilter, ...agentLeadFilter };
  const caseWhere = { ...scopeWhere(ctx, "case"), archivedAt: null, ...branchFilter, ...agentCaseFilter };

  const [
    totalClients,
    newEnquiries,
    activeCases,
    pendingDocs,
    lodgedCases,
    grantedCases,
    refusedCases,
    upcomingDeadlines,
    expiringVisas,
    pendingTasks,
    unpaidInvoices,
    monthlyPayments,
    branches,
    staff,
    todayAppointments,
    urgentDeadlinesList,
    recentActivities,
    latestNews,
    casesBySubclass,
    leadSources,
    recentCases,
    recentConfirmedPayments,
  ] = await Promise.all([
    db.client.count({ where: clientWhere }),
    db.lead.count({ where: { ...leadWhere, createdAt: { gte: since } } }),
    db.visaCase.count({ where: { ...caseWhere, outcome: null, NOT: { stage: "Closed" } } }),
    db.document.count({ where: { agencyId: ctx.agencyId, archivedAt: null, status: { in: ["REQUIRED", "REQUESTED", "UPLOADED", "UNDER_REVIEW"] } } }),
    db.visaCase.count({ where: { ...caseWhere, lodgedAt: { gte: since } } }),
    db.visaCase.count({ where: { ...caseWhere, outcome: "GRANTED", decisionDate: { gte: since } } }),
    db.visaCase.count({ where: { ...caseWhere, outcome: "REFUSED", decisionDate: { gte: since } } }),
    db.deadline.count({ where: { agencyId: ctx.agencyId, completedAt: null, dueDate: { lte: in30Days } } }),
    db.client.count({ where: { ...clientWhere, visaExpiry: { gte: todayStart, lte: in30Days } } }),
    db.task.count({ where: { agencyId: ctx.agencyId, status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } } }),
    can(ctx, "finance")
      ? db.invoice.findMany({ where: { agencyId: ctx.agencyId, status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, select: { total: true, paid: true, credited: true } })
      : [],
    can(ctx, "finance")
      ? db.payment.aggregate({ where: { agencyId: ctx.agencyId, status: "CONFIRMED", toClientFunds: false, receivedAt: { gte: monthStart } }, _sum: { amount: true } })
      : null,
    db.branch.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.appointment.findMany({ where: { agencyId: ctx.agencyId, status: "SCHEDULED", startAt: { gte: todayStart, lt: todayEnd } }, orderBy: { startAt: "asc" }, take: 6 }),
    db.deadline.findMany({ where: { agencyId: ctx.agencyId, completedAt: null, dueDate: { lte: in7Days } }, orderBy: { dueDate: "asc" }, take: 6 }),
    db.activity.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.newsArticle.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.visaCase.groupBy({ by: ["subclassCode"], where: caseWhere, _count: true, orderBy: { _count: { subclassCode: "desc" } }, take: 6 }),
    db.lead.groupBy({ by: ["source"], where: leadWhere, _count: true, orderBy: { _count: { source: "desc" } }, take: 6 }),
    db.visaCase.findMany({ where: { ...caseWhere, createdAt: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)) } }, select: { createdAt: true } }),
    can(ctx, "finance")
      ? db.payment.findMany({ where: { agencyId: ctx.agencyId, status: "CONFIRMED", toClientFunds: false, receivedAt: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)) } }, select: { receivedAt: true, amount: true } })
      : [],
  ]);

  const outstandingAmount = unpaidInvoices.reduce((acc, i) => acc + Math.max(0, Number(i.total) - Number(i.paid) - Number(i.credited)), 0);
  const monthlyRevenue = Number(monthlyPayments?._sum.amount ?? 0);

  // Build 6-month labels
  const months: { key: string; label: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push({
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" }),
    });
  }
  const caseTrend = months.map((m) => ({
    label: m.label,
    value: recentCases.filter((c) => c.createdAt.toISOString().slice(0, 7) === m.key).length,
  }));
  const revTrend = months.map((m) => ({
    label: m.label,
    value: recentConfirmedPayments
      .filter((p) => p.receivedAt.toISOString().slice(0, 7) === m.key)
      .reduce((s, p) => s + Number(p.amount), 0),
  }));

  const kpis = [
    { label: "Total Clients", value: totalClients, href: "/clients" },
    { label: `New Enquiries (${days}d)`, value: newEnquiries, href: "/leads" },
    { label: "Active Cases", value: activeCases, href: "/cases" },
    { label: "Pending Documents", value: pendingDocs, href: "/documents" },
    { label: `Lodged (${days}d)`, value: lodgedCases, href: "/cases?stage=Lodged" },
    { label: `Visa Grants (${days}d)`, value: grantedCases, href: "/cases?stage=Granted" },
    { label: `Visa Refusals (${days}d)`, value: refusedCases, href: "/cases?stage=Refused" },
    { label: "Deadlines (30d)", value: upcomingDeadlines, href: "/tasks" },
    { label: "Expiring Visas (30d)", value: expiringVisas, href: "/clients" },
    { label: "Pending Tasks", value: pendingTasks, href: "/tasks" },
    ...(can(ctx, "finance")
      ? [
          { label: "Outstanding Payments", value: fmtMoney(outstandingAmount), href: "/finance/invoices" },
          { label: "Monthly Revenue", value: fmtMoney(monthlyRevenue), href: "/finance" },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader
        title="Executive Dashboard"
        subtitle={`Agency overview for the last ${days} days`}
        actions={
          <form method="GET" className="flex flex-wrap items-center gap-2">
            <select name="days" defaultValue={String(days)} className="input !w-auto text-[13px]">
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
            </select>
            <select name="branch" defaultValue={sp.branch || ""} className="input !w-auto text-[13px]">
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select name="agent" defaultValue={sp.agent || ""} className="input !w-auto text-[13px]">
              <option value="">All staff</option>
              {staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            <button type="submit" className="h-9 rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Apply</button>
          </form>
        }
      />

      {/* KPI Grid */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="card p-3.5 transition-colors hover:border-primary/50">
            <p className="text-[12px] text-muted">{k.label}</p>
            <p className="mt-1 text-[20px] font-semibold tracking-tight text-fg">{k.value}</p>
          </Link>
        ))}
      </div>

      {/* Charts */}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <TrendBarChart title="Cases Created (6 Months)" data={caseTrend} color="#2563EB" />
        {can(ctx, "finance") ? (
          <TrendBarChart title="Confirmed Revenue (6 Months)" data={revTrend} color="#16A34A" money />
        ) : (
          <BreakdownChart title="Lead Sources" data={leadSources.map((l) => ({ name: l.source, value: l._count }))} />
        )}
        <BreakdownChart title="Cases by Visa Subclass" data={casesBySubclass.map((c) => ({ name: `Subclass ${c.subclassCode}`, value: c._count }))} />
        {can(ctx, "finance") && (
          <BreakdownChart title="Lead Sources" data={leadSources.map((l) => ({ name: l.source, value: l._count }))} />
        )}
      </div>

      {/* Operational Panels */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Today&apos;s Appointments</h2>
            <Link href="/appointments" className="link text-[12px]">View all</Link>
          </div>
          {todayAppointments.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No appointments scheduled for today.</p>
          ) : (
            <div className="divide-y divide-border">
              {todayAppointments.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2 text-[13px]">
                  <div>
                    <p className="font-medium text-fg">{a.title}</p>
                    <p className="text-[12px] text-muted">{a.type}</p>
                  </div>
                  <span className="text-[12px] text-muted">{fmtDateTime(a.startAt, ctx.user.timezone)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Urgent Deadlines (Next 7 Days)</h2>
            <Link href="/tasks" className="link text-[12px]">Manage</Link>
          </div>
          {urgentDeadlinesList.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No urgent deadlines in the next 7 days.</p>
          ) : (
            <div className="divide-y divide-border">
              {urgentDeadlinesList.map((d) => (
                <div key={d.id} className="flex items-center justify-between py-2 text-[13px]">
                  <div>
                    <p className="font-medium text-fg">{d.title}</p>
                    <p className="text-[12px] text-muted">{d.kind}</p>
                  </div>
                  <Badge tone={d.critical ? "danger" : "warning"}>{fmtDate(d.dueDate)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Recent Activities</h2>
          </div>
          {recentActivities.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No recent activity recorded.</p>
          ) : (
            <div className="divide-y divide-border">
              {recentActivities.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg">{a.subject || a.kind}</p>
                    <p className="truncate text-[12px] text-muted">{a.entityType}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted">{fmtDateTime(a.createdAt, ctx.user.timezone)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Latest Migration & News Updates</h2>
            <Link href="/news" className="link text-[12px]">News centre</Link>
          </div>
          {latestNews.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No news articles synced yet. Visit the News Centre to refresh feeds.</p>
          ) : (
            <div className="divide-y divide-border">
              {latestNews.map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg">{n.title}</p>
                    <p className="text-[12px] text-muted">{n.category}</p>
                  </div>
                  <Badge tone={statusTone(n.verification)}>{n.verification}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
