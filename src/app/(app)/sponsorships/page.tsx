import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDate, fmtMoney, statusTone } from "@/lib/utils";

export default async function SponsorshipsPage({ searchParams }: { searchParams: Promise<{ employerId?: string }> }) {
  const ctx = await requireStaff("employers");
  const sp = await searchParams;

  const [sponsorships, employers, clients] = await Promise.all([
    db.sponsorship.findMany({
      where: { agencyId: ctx.agencyId, ...(sp.employerId ? { employerId: sp.employerId } : {}) },
      include: { employer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.employer.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
  ]);

  async function createSponsorship(fd: FormData) {
    "use server";
    const c = await requireStaff("employers", "create");
    const employerId = String(fd.get("employerId"));
    const kind = String(fd.get("kind") || "NOMINATION");
    const expiryStr = String(fd.get("expiryDate") || "");
    const expiryDate = expiryStr ? new Date(`${expiryStr}T00:00:00.000Z`) : null;
    const s = await db.sponsorship.create({
      data: {
        agencyId: c.agencyId, employerId, kind,
        clientId: String(fd.get("clientId") || "") || null,
        occupationCode: String(fd.get("occupationCode") || "") || null,
        reference: String(fd.get("reference") || "") || null,
        status: String(fd.get("status") || "PREPARING"),
        salary: fd.get("salary") ? Number(fd.get("salary")) : null,
        expiryDate,
      },
    });
    if (expiryDate) {
      await db.deadline.create({
        data: { agencyId: c.agencyId, title: `${kind} sponsorship expiry`, kind: "CUSTOM", dueDate: expiryDate, sourceType: "Sponsorship", sourceId: s.id, ownerId: c.user.id },
      });
    }
    revalidatePath("/sponsorships");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Employer Sponsorships" subtitle="SBS, nominations, LMT, and sponsorship expiry tracking" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {sponsorships.length === 0 ? (
            <EmptyState title="No sponsorship records" body="Create an SBS, Nomination, or LMT record for an employer." />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Employer</th><th className="th">Type</th><th className="th">Occupation</th><th className="th">Salary</th><th className="th">Status</th><th className="th">Expiry</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sponsorships.map((s) => (
                    <tr key={s.id}>
                      <td className="td font-medium">{s.employer.name}</td>
                      <td className="td"><Badge>{s.kind}</Badge></td>
                      <td className="td font-mono">{s.occupationCode || "—"}</td>
                      <td className="td">{s.salary ? fmtMoney(s.salary) : "—"}</td>
                      <td className="td"><Badge tone={statusTone(s.status)}>{s.status}</Badge></td>
                      <td className="td text-muted">{fmtDate(s.expiryDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "employers", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Add Sponsorship / Nomination</h2>
            <form action={createSponsorship} className="space-y-3">
              <Field label="Employer" required>
                <select name="employerId" required className="input">
                  <option value="">Select employer...</option>
                  {employers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </Field>
              <Field label="Record Type">
                <select name="kind" className="input"><option value="SBS">Standard Business Sponsorship (SBS)</option><option value="NOMINATION">Nomination</option><option value="LMT">Labour Market Testing (LMT)</option></select>
              </Field>
              <Field label="Linked Employee (Client)">
                <select name="clientId" className="input">
                  <option value="">Optional...</option>
                  {clients.map((cl) => <option key={cl.id} value={cl.id}>{cl.firstName} {cl.lastName} ({cl.number})</option>)}
                </select>
              </Field>
              <Field label="Occupation Code"><input name="occupationCode" className="input font-mono" /></Field>
              <Field label="Annual Salary (AUD)"><input name="salary" type="number" step="100" className="input" /></Field>
              <Field label="Status"><select name="status" className="input"><option>PREPARING</option><option>LODGED</option><option>APPROVED</option><option>EXPIRED</option></select></Field>
              <Field label="Expiry Date"><input name="expiryDate" type="date" className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white hover:bg-primary-hover">Save Record</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
