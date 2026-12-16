import Link from "next/link";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { fmtMoney } from "@/lib/utils";

export default async function FinanceOverviewPage() {
  const ctx = await requireStaff("finance");
  const [invoices, payments, expenses, funds, services] = await Promise.all([
    db.invoice.findMany({ where: { agencyId: ctx.agencyId, NOT: { status: "VOID" } }, select: { total: true, paid: true, credited: true, status: true } }),
    db.payment.aggregate({ where: { agencyId: ctx.agencyId, status: "CONFIRMED", toClientFunds: false }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { agencyId: ctx.agencyId }, _sum: { amount: true } }),
    db.clientFundTransaction.findMany({ where: { agencyId: ctx.agencyId }, select: { kind: true, amount: true } }),
    db.service.findMany({ where: { agencyId: ctx.agencyId, active: true }, orderBy: { name: "asc" } }),
  ]);

  const totalInvoiced = invoices.reduce((s, i) => s + Number(i.total), 0);
  const outstanding = invoices.reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paid) - Number(i.credited)), 0);
  const totalCollected = Number(payments._sum.amount ?? 0);
  const totalExpenses = Number(expenses._sum.amount ?? 0);
  const clientFundsBalance = funds.reduce((s, f) => s + (f.kind === "DEPOSIT" ? Number(f.amount) : -Number(f.amount)), 0);

  async function addService(fd: FormData) {
    "use server";
    const c = await requireStaff("finance", "create");
    const name = String(fd.get("name") || "").trim();
    const price = Number(fd.get("price") || 0);
    if (!name) return;
    await db.service.create({
      data: {
        agencyId: c.agencyId, name, category: String(fd.get("category") || "PROFESSIONAL"),
        price, currency: String(fd.get("currency") || "AUD"), taxable: fd.get("taxable") === "on",
      },
    });
    revalidatePath("/finance");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance Overview"
        subtitle="Separated professional fees, government charges, and client funds"
        actions={
          <div className="flex gap-2">
            <Link href="/finance/invoices" className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-white">Invoices</Link>
            <Link href="/finance/payments" className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-[13px] font-medium">Payments & Client Funds</Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4"><p className="text-[12px] text-muted">Total Invoiced</p><p className="mt-1 text-[20px] font-semibold">{fmtMoney(totalInvoiced)}</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Confirmed Collected</p><p className="mt-1 text-[20px] font-semibold text-success">{fmtMoney(totalCollected)}</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Outstanding Balance</p><p className="mt-1 text-[20px] font-semibold text-warning">{fmtMoney(outstanding)}</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Expenses</p><p className="mt-1 text-[20px] font-semibold">{fmtMoney(totalExpenses)}</p></Card>
        <Card className="p-4"><p className="text-[12px] text-muted">Client Funds Held</p><p className="mt-1 text-[20px] font-semibold text-info">{fmtMoney(clientFundsBalance)}</p></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <h2 className="mb-3">Service Catalogue</h2>
          {services.length === 0 ? <p className="text-[13px] text-muted">No services configured yet.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {services.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <div><p className="font-medium">{s.name}</p><p className="text-[12px] text-muted">{s.category} · {s.taxable ? "Taxable" : "Tax-exempt"}</p></div>
                  <Badge>{fmtMoney(s.price, s.currency)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
        {can(ctx, "finance", "create") && (
          <Card className="p-4">
            <h2 className="mb-3">Add Service Item</h2>
            <form action={addService} className="space-y-3">
              <Field label="Service Name" required><input name="name" required className="input" placeholder="e.g. Subclass 189 Professional Fee" /></Field>
              <Field label="Category"><select name="category" className="input"><option value="PROFESSIONAL">Professional Fee</option><option value="CONSULTATION">Consultation Fee</option><option value="GOVERNMENT">Government Charge</option><option value="THIRD_PARTY">Third-Party Expense</option></select></Field>
              <Field label="Price" required><input name="price" type="number" step="0.01" required className="input" /></Field>
              <Field label="Currency"><select name="currency" className="input"><option>AUD</option><option>NPR</option></select></Field>
              <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="taxable" defaultChecked /> Subject to GST</label>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Add Service</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
