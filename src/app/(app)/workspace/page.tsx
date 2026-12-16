import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDate, fmtDateTime, statusTone } from "@/lib/utils";

export default async function WorkspacePage() {
  const ctx = await requireStaff("dashboard");
  const [myTasks, myCases, myAppointments, notifications] = await Promise.all([
    db.task.findMany({ where: { agencyId: ctx.agencyId, assigneeId: ctx.user.id, status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } }, orderBy: { dueAt: "asc" }, take: 10 }),
    db.visaCase.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null, OR: [{ agentId: ctx.user.id }, { caseOfficerId: ctx.user.id }] }, include: { client: true }, orderBy: { updatedAt: "desc" }, take: 10 }),
    db.appointment.findMany({ where: { agencyId: ctx.agencyId, staffId: ctx.user.id, status: "SCHEDULED", startAt: { gte: new Date() } }, orderBy: { startAt: "asc" }, take: 8 }),
    db.notification.findMany({ where: { userId: ctx.user.id, readAt: null }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  return (
    <div>
      <PageHeader title="My Workspace" subtitle={`Signed in as ${ctx.user.name}`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>My Open Tasks ({myTasks.length})</h2>
            <Link href="/tasks" className="link text-[12px]">All tasks</Link>
          </div>
          {myTasks.length === 0 ? <p className="text-[13px] text-muted">No open tasks assigned to you.</p> : (
            <div className="divide-y divide-border">
              {myTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2 text-[13px]">
                  <span className="font-medium">{t.title}</span>
                  <div className="flex items-center gap-2">
                    {t.dueAt && <span className="text-[12px] text-muted">{fmtDate(t.dueAt)}</span>}
                    <Badge tone={statusTone(t.priority)}>{t.priority}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>My Assigned Cases ({myCases.length})</h2>
            <Link href="/cases" className="link text-[12px]">All cases</Link>
          </div>
          {myCases.length === 0 ? <p className="text-[13px] text-muted">No cases assigned to you.</p> : (
            <div className="divide-y divide-border">
              {myCases.map((c) => (
                <Link key={c.id} href={`/cases/${c.id}`} className="flex items-center justify-between py-2 text-[13px] hover:bg-surface-2 px-1 rounded">
                  <span><span className="font-medium">{c.number}</span> · {c.client.firstName} {c.client.lastName} ({c.subclassCode})</span>
                  <Badge tone={statusTone(c.stage)}>{c.stage}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>Upcoming Appointments</h2>
            <Link href="/appointments" className="link text-[12px]">Calendar</Link>
          </div>
          {myAppointments.length === 0 ? <p className="text-[13px] text-muted">No upcoming appointments.</p> : (
            <div className="divide-y divide-border">
              {myAppointments.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2 text-[13px]">
                  <span className="font-medium">{a.title}</span>
                  <span className="text-[12px] text-muted">{fmtDateTime(a.startAt, ctx.user.timezone)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>Unread Notifications ({notifications.length})</h2>
            <Link href="/notifications" className="link text-[12px]">View all</Link>
          </div>
          {notifications.length === 0 ? <p className="text-[13px] text-muted">You are all caught up.</p> : (
            <div className="divide-y divide-border">
              {notifications.map((n) => (
                <div key={n.id} className="py-2 text-[13px]">
                  <p className="font-medium">{n.title}</p>
                  {n.body && <p className="text-[12px] text-muted">{n.body}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
