import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDate, fmtMoney } from "@/lib/utils";

export default async function ExpensesPage() {
  const ctx = await requireStaff("finance");
  const expenses = await db.expense.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { date: "desc" }, take: 80 });

  async function addExpense(fd: FormData) {
    "use server";
    const c = await requireStaff("finance", "create");
    const description = String(fd.get("description") || "").trim();
    const amount = Number(fd.get("amount") || 0);
    if (!description || amount <= 0) return;
    await db.expense.create({
      data: {
        agencyId: c.agencyId,
        date: new Date(`${String(fd.get("date") || new Date().toISOString().slice(0, 10))}T00:00:00.000Z`),
        category: String(fd.get("category") || "General"),
        description,
        amount,
        currency: String(fd.get("currency") || "AUD"),
        createdById: c.user.id,
      },
    });
    revalidatePath("/finance/expenses");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Expenses" subtitle="Practice and disbursement expenses" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {expenses.length === 0 ? <EmptyState title="No expenses recorded" body="Add an expense on the right." /> : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Date</th><th className="th">Category</th><th className="th">Description</th><th className="th text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {expenses.map((e) => (
                    <tr key={e.id}><td className="td text-muted">{fmtDate(e.date)}</td><td className="td">{e.category}</td><td className="td">{e.description}</td><td className="td text-right font-medium">{fmtMoney(e.amount, e.currency)}</td></tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "finance", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Record Expense</h2>
            <form action={addExpense} className="space-y-3">
              <Field label="Date" required><input name="date" type="date" required className="input" /></Field>
              <Field label="Category"><input name="category" defaultValue="Office" className="input" /></Field>
              <Field label="Description" required><input name="description" required className="input" /></Field>
              <Field label="Amount" required><input name="amount" type="number" step="0.01" required className="input" /></Field>
              <Field label="Currency"><select name="currency" className="input"><option>AUD</option><option>NPR</option></select></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Save Expense</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
