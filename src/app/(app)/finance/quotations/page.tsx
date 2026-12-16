import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { nextNumber } from "@/server/audit";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDate, fmtMoney, statusTone } from "@/lib/utils";

export default async function QuotationsPage() {
  const ctx = await requireStaff("finance");
  const [quotations, clients] = await Promise.all([
    db.quotation.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 150 }),
  ]);
  const clientMap = Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`]));

  async function createQuote(fd: FormData) {
    "use server";
    const c = await requireStaff("finance", "create");
    const clientId = String(fd.get("clientId") || "") || null;
    const desc = String(fd.get("description") || "Migration Services");
    const amount = Number(fd.get("amount") || 0);
    const tax = Number((amount * 0.1).toFixed(2));
    const total = Number((amount + tax).toFixed(2));
    await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, c.agencyId, "QUOTATION", "QT-");
      await tx.quotation.create({
        data: {
          agencyId: c.agencyId, number, clientId, currency: String(fd.get("currency") || "AUD"),
          subtotal: amount, tax, total, items: [{ description: desc, amount }], createdById: c.user.id,
        },
      });
    });
    revalidatePath("/finance/quotations");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Quotations" subtitle="Fee proposals and estimates" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {quotations.length === 0 ? <EmptyState title="No quotations yet" body="Create a fee quotation on the right." /> : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Quote</th><th className="th">Client</th><th className="th">Total</th><th className="th">Status</th><th className="th">Date</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {quotations.map((q) => (
                    <tr key={q.id}>
                      <td className="td font-mono font-medium">{q.number}</td>
                      <td className="td">{q.clientId ? clientMap[q.clientId] || "Client" : "—"}</td>
                      <td className="td font-medium">{fmtMoney(q.total, q.currency)}</td>
                      <td className="td"><Badge tone={statusTone(q.status)}>{q.status}</Badge></td>
                      <td className="td text-muted">{fmtDate(q.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "finance", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">New Quotation</h2>
            <form action={createQuote} className="space-y-3">
              <Field label="Client"><select name="clientId" className="input"><option value="">Optional...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
              <Field label="Description" required><input name="description" required className="input" /></Field>
              <Field label="Subtotal (excl. GST)" required><input name="amount" type="number" step="0.01" required className="input" /></Field>
              <Field label="Currency"><select name="currency" className="input"><option>AUD</option><option>NPR</option></select></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Create Quotation</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
