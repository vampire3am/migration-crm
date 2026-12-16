import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

export default async function CompliancePage() {
  const ctx = await requireStaff("compliance");
  const [complaints, conflicts, agents] = await Promise.all([
    db.complaint.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { receivedAt: "desc" } }),
    db.conflictOfInterest.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" } }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, NOT: { marn: null } }, select: { id: true, name: true, marn: true, marnExpiry: true } }),
  ]);

  async function addComplaint(fd: FormData) {
    "use server";
    const c = await requireStaff("compliance", "create");
    await db.complaint.create({
      data: {
        agencyId: c.agencyId,
        receivedAt: new Date(`${String(fd.get("receivedAt") || new Date().toISOString().slice(0, 10))}T00:00:00.000Z`),
        summary: String(fd.get("summary") || "").trim(),
        createdById: c.user.id,
      },
    });
    revalidatePath("/compliance");
  }

  async function addConflict(fd: FormData) {
    "use server";
    const c = await requireStaff("compliance", "create");
    await db.conflictOfInterest.create({
      data: {
        agencyId: c.agencyId,
        description: String(fd.get("description") || "").trim(),
        mitigation: String(fd.get("mitigation") || "").trim() || null,
        declaredById: c.user.id,
      },
    });
    revalidatePath("/compliance");
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Compliance & Governance" subtitle="MARN registration register, complaints register, and conflict-of-interest declarations" />

      <Card className="p-4">
        <h2 className="mb-3">Registered Migration Agents (MARN)</h2>
        {agents.length === 0 ? <p className="text-[13px] text-muted">No MARN numbers recorded on staff profiles.</p> : (
          <div className="divide-y divide-border text-[13px]">
            {agents.map((a) => (
              <div key={a.id} className="flex justify-between py-2"><span className="font-medium">{a.name}</span><span className="font-mono">MARN {a.marn} {a.marnExpiry ? `(Exp: ${fmtDate(a.marnExpiry)})` : ""}</span></div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <h2>Complaints Register ({complaints.length})</h2>
          {complaints.map((cp) => (
            <div key={cp.id} className="flex justify-between border-b border-border pb-2 text-[13px]">
              <div><p>{cp.summary}</p><p className="text-[11px] text-muted">{fmtDate(cp.receivedAt)}</p></div>
              <Badge>{cp.status}</Badge>
            </div>
          ))}
          {can(ctx, "compliance", "create") && (
            <form action={addComplaint} className="space-y-2 pt-2">
              <Field label="Received Date" required><input name="receivedAt" type="date" required className="input" /></Field>
              <Field label="Summary" required><textarea name="summary" required className="input" /></Field>
              <button type="submit" className="h-9 rounded-md bg-primary px-3 text-[13px] font-medium text-white">Log Complaint</button>
            </form>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2>Conflicts of Interest ({conflicts.length})</h2>
          {conflicts.map((cf) => (
            <div key={cf.id} className="border-b border-border pb-2 text-[13px]">
              <p className="font-medium">{cf.description}</p>
              {cf.mitigation && <p className="text-[12px] text-muted">Mitigation: {cf.mitigation}</p>}
            </div>
          ))}
          {can(ctx, "compliance", "create") && (
            <form action={addConflict} className="space-y-2 pt-2">
              <Field label="Conflict Description" required><input name="description" required className="input" /></Field>
              <Field label="Mitigation Plan"><input name="mitigation" className="input" /></Field>
              <button type="submit" className="h-9 rounded-md border border-border bg-surface-2 px-3 text-[13px] font-medium">Record Declaration</button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
