import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDateTime, statusTone } from "@/lib/utils";

export default async function AppointmentsPage() {
  const ctx = await requireStaff("appointments");
  const [appointments, staff, clients, leads] = await Promise.all([
    db.appointment.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { startAt: "desc" }, take: 80 }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 150 }),
    db.lead.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null, convertedClientId: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 150 }),
  ]);

  const staffMap = Object.fromEntries(staff.map((s) => [s.id, s.name]));

  async function bookAppointment(fd: FormData) {
    "use server";
    const c = await requireStaff("appointments", "create");
    const title = String(fd.get("title") || "").trim();
    const staffId = String(fd.get("staffId") || c.user.id);
    const startAt = new Date(String(fd.get("startAt")));
    const durationMin = Math.max(15, Number(fd.get("duration") || 45));
    const endAt = new Date(startAt.getTime() + durationMin * 60_000);
    if (!title || isNaN(startAt.getTime())) return;

    // Conflict prevention: check overlapping scheduled appointments for staff member
    const conflict = await db.appointment.findFirst({
      where: { agencyId: c.agencyId, staffId, status: "SCHEDULED", startAt: { lt: endAt }, endAt: { gt: startAt } },
    });
    if (conflict) return;

    await db.appointment.create({
      data: {
        agencyId: c.agencyId, title, type: String(fd.get("type") || "Consultation"),
        startAt, endAt, timezone: c.user.timezone, staffId,
        clientId: String(fd.get("clientId") || "") || null,
        leadId: String(fd.get("leadId") || "") || null,
        location: String(fd.get("location") || "") || null,
        meetingLink: String(fd.get("meetingLink") || "") || null,
        notes: String(fd.get("notes") || "") || null,
        createdById: c.user.id,
      },
    });
    revalidatePath("/appointments");
    revalidatePath("/calendar");
  }

  async function updateStatus(fd: FormData) {
    "use server";
    const c = await requireStaff("appointments", "edit");
    const id = String(fd.get("id"));
    const status = String(fd.get("status")) as "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
    await db.appointment.updateMany({ where: { id, agencyId: c.agencyId }, data: { status } });
    revalidatePath("/appointments");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Appointments & Consultations" subtitle="Booking with conflict prevention, timezone display, and ICS calendar export" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {appointments.length === 0 ? (
            <EmptyState title="No appointments scheduled" body="Book a consultation using the form on the right." />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Appointment</th><th className="th">When</th><th className="th">Staff</th><th className="th">Status</th><th className="th text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {appointments.map((a) => (
                    <tr key={a.id}>
                      <td className="td"><p className="font-medium">{a.title}</p><p className="text-[12px] text-muted">{a.type} {a.location ? `· ${a.location}` : ""}</p></td>
                      <td className="td text-[12px]">{fmtDateTime(a.startAt, ctx.user.timezone)}</td>
                      <td className="td text-muted">{staffMap[a.staffId] || "Staff"}</td>
                      <td className="td"><Badge tone={statusTone(a.status)}>{a.status}</Badge></td>
                      <td className="td text-right">
                        <div className="flex justify-end gap-1.5">
                          <a href={`/api/appointments/${a.id}/ics`} className="rounded border border-border px-2 py-1 text-[11px] hover:bg-surface-2">ICS</a>
                          {a.status === "SCHEDULED" && can(ctx, "appointments", "edit") && (
                            <form action={updateStatus}>
                              <input type="hidden" name="id" value={a.id} />
                              <input type="hidden" name="status" value="COMPLETED" />
                              <button type="submit" className="rounded border border-border px-2 py-1 text-[11px] hover:bg-surface-2">Complete</button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>

        {can(ctx, "appointments", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Book Appointment</h2>
            <form action={bookAppointment} className="space-y-3">
              <Field label="Title" required><input name="title" required className="input" placeholder="Initial Migration Consultation" /></Field>
              <Field label="Type"><select name="type" className="input"><option>Initial Consultation</option><option>Document Review</option><option>Lodgement Review</option><option>Follow-up</option></select></Field>
              <Field label="Staff Member"><select name="staffId" className="input">{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <Field label="Start Date & Time" required><input name="startAt" type="datetime-local" required className="input" /></Field>
              <Field label="Duration (minutes)"><input name="duration" type="number" defaultValue="45" min="15" step="15" className="input" /></Field>
              <Field label="Client"><select name="clientId" className="input"><option value="">Optional...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
              <Field label="Lead"><select name="leadId" className="input"><option value="">Optional...</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.firstName} {l.lastName}</option>)}</select></Field>
              <Field label="Location / Meeting Link"><input name="location" className="input" placeholder="Office or video link" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white hover:bg-primary-hover">Book Appointment</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
