import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDate, statusTone } from "@/lib/utils";

export default async function SkillsAssessmentsPage() {
  const ctx = await requireStaff("occupations");
  const [records, clients, authorities] = await Promise.all([
    db.skillsAssessment.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
    db.assessingAuthority.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { code: "asc" } }),
  ]);
  const clientMap = Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`]));

  async function createRecord(fd: FormData) {
    "use server";
    const c = await requireStaff("occupations", "create");
    const clientId = String(fd.get("clientId"));
    const authorityCode = String(fd.get("authorityCode"));
    const occupationCode = String(fd.get("occupationCode"));
    const expiryStr = String(fd.get("expiryDate") || "");
    const expiryDate = expiryStr ? new Date(`${expiryStr}T00:00:00.000Z`) : null;
    const rec = await db.skillsAssessment.create({
      data: {
        agencyId: c.agencyId, clientId, authorityCode, occupationCode,
        reference: String(fd.get("reference") || "") || null,
        outcome: String(fd.get("outcome") || "PENDING"),
        expiryDate,
      },
    });
    if (expiryDate) {
      await db.deadline.create({
        data: { agencyId: c.agencyId, title: `Skills assessment expiry (${occupationCode})`, kind: "SKILLS_ASSESSMENT", dueDate: expiryDate, clientId, sourceType: "SkillsAssessment", sourceId: rec.id, ownerId: c.user.id },
      });
    }
    revalidatePath("/skills-assessments");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Skills Assessments" subtitle="Track assessing authority applications, outcomes, and validity reminders" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {records.length === 0 ? <EmptyState title="No skills assessments" body="Record a client's skills assessment application on the right." /> : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Client</th><th className="th">Authority</th><th className="th">Occupation</th><th className="th">Ref</th><th className="th">Outcome</th><th className="th">Expiry</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="td font-medium">{clientMap[r.clientId] || "Client"}</td>
                      <td className="td">{r.authorityCode}</td>
                      <td className="td font-mono">{r.occupationCode}</td>
                      <td className="td font-mono text-muted">{r.reference || "—"}</td>
                      <td className="td"><Badge tone={statusTone(r.outcome)}>{r.outcome}</Badge></td>
                      <td className="td text-muted">{fmtDate(r.expiryDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "occupations", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Add Skills Assessment</h2>
            <form action={createRecord} className="space-y-3">
              <Field label="Client" required><select name="clientId" required className="input"><option value="">Select...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
              <Field label="Authority" required><select name="authorityCode" required className="input">{authorities.map((a) => <option key={a.id} value={a.code}>{a.code}</option>)}</select></Field>
              <Field label="Occupation Code" required><input name="occupationCode" required className="input font-mono" /></Field>
              <Field label="Reference"><input name="reference" className="input" /></Field>
              <Field label="Outcome"><select name="outcome" className="input"><option>PENDING</option><option>SUITABLE</option><option>NOT_SUITABLE</option></select></Field>
              <Field label="Expiry Date"><input name="expiryDate" type="date" className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Save Record</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
