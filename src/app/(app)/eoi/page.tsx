import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { AU_STATES, fmtDate, statusTone } from "@/lib/utils";

export default async function EoiPage() {
  const ctx = await requireStaff("eoi");
  const [eois, nominations, clients] = await Promise.all([
    db.eoi.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" } }),
    db.stateNomination.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
  ]);
  const clientMap = Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`]));

  async function createEoi(fd: FormData) {
    "use server";
    const c = await requireStaff("eoi", "create");
    const clientId = String(fd.get("clientId"));
    const occupationCode = String(fd.get("occupationCode"));
    const claimedPoints = Number(fd.get("claimedPoints") || 65);
    const expiryStr = String(fd.get("expiryDate") || "");
    const expiryDate = expiryStr ? new Date(`${expiryStr}T00:00:00.000Z`) : null;
    const eoi = await db.eoi.create({
      data: {
        agencyId: c.agencyId, clientId, occupationCode, claimedPoints,
        reference: String(fd.get("reference") || "") || null,
        subclasses: String(fd.get("subclasses") || "189,190").split(",").map((s) => s.trim()).filter(Boolean),
        states: String(fd.get("states") || "").split(",").map((s) => s.trim()).filter(Boolean),
        status: String(fd.get("status") || "SUBMITTED"),
        expiryDate,
      },
    });
    if (expiryDate) {
      await db.deadline.create({
        data: { agencyId: c.agencyId, title: `EOI expiry (${occupationCode})`, kind: "EOI_EXPIRY", dueDate: expiryDate, clientId, sourceType: "Eoi", sourceId: eoi.id, ownerId: c.user.id },
      });
    }
    revalidatePath("/eoi");
  }

  async function createNomination(fd: FormData) {
    "use server";
    const c = await requireStaff("eoi", "create");
    await db.stateNomination.create({
      data: {
        agencyId: c.agencyId,
        clientId: String(fd.get("clientId")),
        state: String(fd.get("state")),
        kind: String(fd.get("kind") || "ROI"),
        subclass: String(fd.get("subclass") || "190"),
        reference: String(fd.get("reference") || "") || null,
        status: String(fd.get("status") || "SUBMITTED"),
      },
    });
    revalidatePath("/eoi");
  }

  return (
    <div className="space-y-6">
      <PageHeader title="EOI, ROI & State Nomination" subtitle="Manual SkillSelect & State/Territory nomination tracking (NSW, VIC, QLD, SA, WA, TAS, NT, ACT)" />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4">
            <h2 className="mb-3">Expressions of Interest ({eois.length})</h2>
            {eois.length === 0 ? <EmptyState title="No EOIs recorded" body="Add a client's SkillSelect EOI on the right." /> : (
              <div className="divide-y divide-border text-[13px]">
                {eois.map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <p className="font-medium">{clientMap[e.clientId] || "Client"} · {e.occupationCode}</p>
                      <p className="text-[12px] text-muted">Ref: {e.reference || "—"} · Subclasses: {e.subclasses.join(", ")} · Exp: {fmtDate(e.expiryDate)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="info">{e.claimedPoints} pts</Badge>
                      <Badge tone={statusTone(e.status)}>{e.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3">State Nominations & ROIs ({nominations.length})</h2>
            {nominations.length === 0 ? <p className="text-[13px] text-muted">No state nominations or ROIs recorded.</p> : (
              <div className="divide-y divide-border text-[13px]">
                {nominations.map((n) => (
                  <div key={n.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium">{n.state} · {n.kind} (Subclass {n.subclass})</p>
                      <p className="text-[12px] text-muted">{clientMap[n.clientId] || "Client"} · Ref: {n.reference || "—"}</p>
                    </div>
                    <Badge tone={statusTone(n.status)}>{n.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {can(ctx, "eoi", "create") && (
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="mb-3">New EOI</h2>
              <form action={createEoi} className="space-y-3">
                <Field label="Client" required><select name="clientId" required className="input"><option value="">Select...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
                <Field label="EOI Reference"><input name="reference" className="input font-mono" placeholder="E00..." /></Field>
                <Field label="Occupation Code" required><input name="occupationCode" required className="input font-mono" /></Field>
                <Field label="Claimed Points" required><input name="claimedPoints" type="number" defaultValue="65" required className="input" /></Field>
                <Field label="Subclasses"><input name="subclasses" defaultValue="189, 190, 491" className="input" /></Field>
                <Field label="Expiry Date"><input name="expiryDate" type="date" className="input" /></Field>
                <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Save EOI</button>
              </form>
            </Card>

            <Card className="p-4">
              <h2 className="mb-3">New State ROI / Nomination</h2>
              <form action={createNomination} className="space-y-3">
                <Field label="Client" required><select name="clientId" required className="input"><option value="">Select...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
                <Field label="State / Territory"><select name="state" className="input">{AU_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
                <Field label="Type"><select name="kind" className="input"><option value="ROI">Registration of Interest (ROI)</option><option value="NOMINATION">State Nomination</option></select></Field>
                <Field label="Subclass"><select name="subclass" className="input"><option>190</option><option>491</option></select></Field>
                <Field label="Reference"><input name="reference" className="input" /></Field>
                <button type="submit" className="h-9 w-full rounded-md border border-border bg-surface-2 text-[13px] font-medium">Save Nomination</button>
              </form>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
