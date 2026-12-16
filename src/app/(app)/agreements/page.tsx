import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { audit, nextNumber } from "@/server/audit";
import { sha256 } from "@/lib/crypto";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDateTime, statusTone } from "@/lib/utils";

export default async function AgreementsPage() {
  const ctx = await requireStaff("agreements");
  const [agreements, templates, clients, cases] = await Promise.all([
    db.agreement.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" } }),
    db.agreementTemplate.findMany({ where: { agencyId: ctx.agencyId, active: true } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
    db.visaCase.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, number: true, subclassCode: true }, take: 200 }),
  ]);
  const clientMap = Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`]));

  async function createAgreement(fd: FormData) {
    "use server";
    const c = await requireStaff("agreements", "create");
    const clientId = String(fd.get("clientId"));
    const caseId = String(fd.get("caseId") || "") || null;
    const templateId = String(fd.get("templateId") || "") || null;
    const title = String(fd.get("title") || "Service Agreement").trim();

    const [agency, client, tpl, vCase] = await Promise.all([
      db.agency.findUniqueOrThrow({ where: { id: c.agencyId } }),
      db.client.findUniqueOrThrow({ where: { id: clientId } }),
      templateId ? db.agreementTemplate.findUnique({ where: { id: templateId } }) : null,
      caseId ? db.visaCase.findUnique({ where: { id: caseId } }) : null,
    ]);

    let body = String(fd.get("body") || tpl?.body || "");
    body = body
      .replaceAll("{{agency.name}}", agency.name)
      .replaceAll("{{agency.abn}}", agency.abn || "N/A")
      .replaceAll("{{client.fullName}}", `${client.firstName} ${client.lastName}`)
      .replaceAll("{{client.number}}", client.number)
      .replaceAll("{{case.description}}", vCase ? `Visa Case ${vCase.number} (Subclass ${vCase.subclassCode})` : "Migration Advice & Assistance");

    await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, c.agencyId, "AGREEMENT", "AGR-");
      const ag = await tx.agreement.create({
        data: {
          agencyId: c.agencyId, number, clientId, caseId, templateId, title, body,
          status: "SENT", sentAt: new Date(), bodyHash: sha256(body), createdById: c.user.id,
        },
      });
      await audit(c, "CREATE_AGREEMENT", "Agreement", ag.id, `Sent ${number} to ${client.number}`, undefined, tx);
    });
    revalidatePath("/agreements");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Service Agreements" subtitle="Merge-field agreements with client portal acceptance, signature capture, and PDF export" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {agreements.length === 0 ? <EmptyState title="No agreements yet" body="Generate a client service agreement on the right." /> : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Number</th><th className="th">Client</th><th className="th">Title</th><th className="th">Status</th><th className="th">Accepted</th><th className="th text-right">PDF</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {agreements.map((a) => (
                    <tr key={a.id}>
                      <td className="td font-mono font-medium">{a.number}</td>
                      <td className="td">{clientMap[a.clientId] || "Client"}</td>
                      <td className="td">{a.title}</td>
                      <td className="td"><Badge tone={statusTone(a.status)}>{a.status}</Badge></td>
                      <td className="td text-[12px] text-muted">{a.acceptedAt ? `${a.acceptedName} · ${fmtDateTime(a.acceptedAt)}` : "—"}</td>
                      <td className="td text-right"><a href={`/api/agreements/${a.id}/pdf`} className="link text-[12px]">Download PDF</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "agreements", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Generate & Send Agreement</h2>
            <form action={createAgreement} className="space-y-3">
              <Field label="Client" required><select name="clientId" required className="input"><option value="">Select...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
              <Field label="Visa Case"><select name="caseId" className="input"><option value="">Optional...</option>{cases.map((c) => <option key={c.id} value={c.id}>{c.number} (Subclass {c.subclassCode})</option>)}</select></Field>
              <Field label="Template"><select name="templateId" className="input">{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
              <Field label="Title" required><input name="title" defaultValue="Migration Service Agreement" required className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Send to Client Portal</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
