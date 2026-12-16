import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { daysUntil, fmtDate, statusTone } from "@/lib/utils";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requireStaff("tasks");
  const sp = await searchParams;

  const [tasks, deadlines, staff, clients, cases] = await Promise.all([
    db.task.findMany({
      where: { agencyId: ctx.agencyId, ...(sp.status ? { status: sp.status as "TODO" } : {}) },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }],
      take: 100,
    }),
    db.deadline.findMany({
      where: { agencyId: ctx.agencyId, completedAt: null },
      orderBy: { dueDate: "asc" },
      take: 60,
    }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 150 }),
    db.visaCase.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, number: true, subclassCode: true }, take: 150 }),
  ]);

  const staffMap = Object.fromEntries(staff.map((s) => [s.id, s.name]));

  async function createTask(fd: FormData) {
    "use server";
    const c = await requireStaff("tasks", "create");
    const title = String(fd.get("title") || "").trim();
    if (!title) return;
    const dueStr = String(fd.get("dueAt") || "");
    await db.task.create({
      data: {
        agencyId: c.agencyId, title,
        description: String(fd.get("description") || "") || null,
        priority: (String(fd.get("priority") || "NORMAL")) as "LOW" | "NORMAL" | "HIGH" | "URGENT",
        dueAt: dueStr ? new Date(dueStr) : null,
        assigneeId: String(fd.get("assigneeId") || c.user.id),
        clientId: String(fd.get("clientId") || "") || null,
        caseId: String(fd.get("caseId") || "") || null,
        recurrence: String(fd.get("recurrence") || "") || null,
        createdById: c.user.id,
      },
    });
    revalidatePath("/tasks");
  }

  async function setTaskStatus(fd: FormData) {
    "use server";
    const c = await requireStaff("tasks", "edit");
    const id = String(fd.get("id"));
    const status = String(fd.get("status")) as "TODO" | "IN_PROGRESS" | "BLOCKED" | "DONE" | "CANCELLED";
    await db.task.updateMany({
      where: { id, agencyId: c.agencyId },
      data: { status, completedAt: status === "DONE" ? new Date() : null },
    });
    revalidatePath("/tasks");
  }

  async function createDeadline(fd: FormData) {
    "use server";
    const c = await requireStaff("tasks", "create");
    const title = String(fd.get("title") || "").trim();
    const dueStr = String(fd.get("dueDate") || "");
    if (!title || !dueStr) return;
    await db.deadline.create({
      data: {
        agencyId: c.agencyId, title,
        kind: String(fd.get("kind") || "CUSTOM"),
        dueDate: new Date(`${dueStr}T00:00:00.000Z`),
        timezone: String(fd.get("timezone") || c.user.timezone),
        clientId: String(fd.get("clientId") || "") || null,
        caseId: String(fd.get("caseId") || "") || null,
        ownerId: String(fd.get("ownerId") || c.user.id),
        critical: fd.get("critical") === "on",
      },
    });
    revalidatePath("/tasks");
  }

  async function confirmDeadline(fd: FormData) {
    "use server";
    const c = await requireStaff("tasks", "edit");
    const id = String(fd.get("id"));
    await db.deadline.updateMany({
      where: { id, agencyId: c.agencyId },
      data: { confirmedById: c.user.id, confirmedAt: new Date() },
    });
    revalidatePath("/tasks");
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Tasks & Deadlines" subtitle="Work assignments, legal deadlines, and automated reminder tracking" />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4">
            <h2 className="mb-3">Tasks ({tasks.length})</h2>
            {tasks.length === 0 ? <EmptyState title="No tasks" body="Create a task on the right." /> : (
              <div className="divide-y divide-border text-[13px]">
                {tasks.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className={`font-medium ${t.status === "DONE" ? "line-through text-muted" : "text-fg"}`}>{t.title}</p>
                      <p className="text-[12px] text-muted">
                        {t.assigneeId ? staffMap[t.assigneeId] || "Staff" : "Unassigned"} · Due {fmtDate(t.dueAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(t.priority)}>{t.priority}</Badge>
                      <form action={setTaskStatus} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={t.id} />
                        <select name="status" defaultValue={t.status} className="h-7 rounded border border-border bg-surface px-1.5 text-[12px]">
                          <option value="TODO">To Do</option><option value="IN_PROGRESS">In Progress</option><option value="BLOCKED">Blocked</option><option value="DONE">Done</option>
                        </select>
                        <button type="submit" className="h-7 rounded border border-border px-2 text-[11px] hover:bg-surface-2">Save</button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3">Active Deadlines ({deadlines.length})</h2>
            {deadlines.length === 0 ? <p className="text-[13px] text-muted">No active deadlines.</p> : (
              <div className="divide-y divide-border text-[13px]">
                {deadlines.map((d) => {
                  const days = daysUntil(d.dueDate);
                  return (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <p className="font-medium text-fg">{d.title}</p>
                        <p className="text-[12px] text-muted">{d.kind} · {d.timezone} · {days !== null ? (days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`) : ""}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={days !== null && days <= 7 ? "danger" : "warning"}>{fmtDate(d.dueDate)}</Badge>
                        {d.critical && !d.confirmedAt && (
                          <form action={confirmDeadline}>
                            <input type="hidden" name="id" value={d.id} />
                            <button type="submit" className="rounded border border-danger/40 px-2 py-0.5 text-[11px] text-danger hover:bg-danger/10">Confirm Legal Deadline</button>
                          </form>
                        )}
                        {d.confirmedAt && <Badge tone="success">Confirmed</Badge>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {can(ctx, "tasks", "create") && (
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="mb-3">New Task</h2>
              <form action={createTask} className="space-y-3">
                <Field label="Title" required><input name="title" required className="input" /></Field>
                <Field label="Assignee"><select name="assigneeId" className="input">{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
                <Field label="Priority"><select name="priority" defaultValue="NORMAL" className="input"><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></Field>
                <Field label="Due Date"><input name="dueAt" type="date" className="input" /></Field>
                <Field label="Client"><select name="clientId" className="input"><option value="">Optional...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
                <Field label="Case"><select name="caseId" className="input"><option value="">Optional...</option>{cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}</select></Field>
                <Field label="Description"><textarea name="description" className="input" /></Field>
                <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white hover:bg-primary-hover">Create Task</button>
              </form>
            </Card>

            <Card className="p-4">
              <h2 className="mb-3">New Deadline</h2>
              <form action={createDeadline} className="space-y-3">
                <Field label="Title" required><input name="title" required className="input" /></Field>
                <Field label="Kind">
                  <select name="kind" className="input">
                    <option value="VISA_EXPIRY">Visa Expiry</option><option value="GOV_REQUEST">Government Request</option>
                    <option value="REVIEW">Review Deadline</option><option value="INVITATION">Invitation Deadline</option>
                    <option value="MEDICAL">Medical</option><option value="POLICE">Police Clearance</option><option value="CUSTOM">Custom</option>
                  </select>
                </Field>
                <Field label="Due Date" required><input name="dueDate" type="date" required className="input" /></Field>
                <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="critical" /> Critical legal deadline (requires confirmation)</label>
                <button type="submit" className="h-9 w-full rounded-md border border-border bg-surface-2 text-[13px] font-medium hover:bg-border/60">Add Deadline</button>
              </form>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
