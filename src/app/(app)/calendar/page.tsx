import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export default async function CalendarPage() {
  const ctx = await requireStaff("appointments");
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * 86400_000);

  const [appointments, deadlines] = await Promise.all([
    db.appointment.findMany({ where: { agencyId: ctx.agencyId, status: "SCHEDULED", startAt: { gte: now, lte: in30 } }, orderBy: { startAt: "asc" } }),
    db.deadline.findMany({ where: { agencyId: ctx.agencyId, completedAt: null, dueDate: { lte: in30 } }, orderBy: { dueDate: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Calendar & Agenda (Next 30 Days)"
        subtitle={`Timezone: ${ctx.user.timezone}`}
        actions={<Link href="/appointments" className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-white">Book Appointment</Link>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3">Scheduled Appointments ({appointments.length})</h2>
          {appointments.length === 0 ? <p className="text-[13px] text-muted">No upcoming appointments in the next 30 days.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {appointments.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2">
                  <div><p className="font-medium">{a.title}</p><p className="text-[12px] text-muted">{a.type}</p></div>
                  <span className="text-[12px] text-muted">{fmtDateTime(a.startAt, ctx.user.timezone)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="mb-3">Upcoming Deadlines ({deadlines.length})</h2>
          {deadlines.length === 0 ? <p className="text-[13px] text-muted">No deadlines in the next 30 days.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {deadlines.map((d) => (
                <div key={d.id} className="flex items-center justify-between py-2">
                  <div><p className="font-medium">{d.title}</p><p className="text-[12px] text-muted">{d.kind}</p></div>
                  <Badge tone="warning">{fmtDate(d.dueDate)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
