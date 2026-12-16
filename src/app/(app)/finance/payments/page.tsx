import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { addClientFundAction, confirmPaymentAction, reconcilePaymentAction } from "@/server/actions/finance";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { fmtDate, fmtMoney, statusTone } from "@/lib/utils";

export default async function PaymentsPage() {
  const ctx = await requireStaff("finance");
  const [payments, funds, clients] = await Promise.all([
    db.payment.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 80 }),
    db.clientFundTransaction.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
  ]);
  const clientMap = Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`]));
  const canApprove = can(ctx, "finance", "approve");

  return (
    <div className="space-y-6">
      <PageHeader title="Payments, Reconciliation & Client Funds" subtitle="Manual bank transfer verification, reconciliation, and separated client trust/funds ledger" />

      <Card className="overflow-x-auto">
        <div className="border-b border-border px-4 py-3"><h2 className="text-[14px] font-semibold">Payments ({payments.length})</h2></div>
        <table className="w-full border-collapse">
          <thead className="border-b border-border bg-surface-2/60">
            <tr><th className="th">Receipt</th><th className="th">Client</th><th className="th">Amount</th><th className="th">Method / Ref</th><th className="th">Status</th><th className="th">Reconciled</th><th className="th text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="td font-mono font-medium">{p.number}</td>
                <td className="td">{clientMap[p.clientId] || "Client"}</td>
                <td className="td font-medium">{fmtMoney(p.amount, p.currency)}</td>
                <td className="td text-[12px] text-muted">{p.method} {p.reference ? `· ${p.reference}` : ""}</td>
                <td className="td"><Badge tone={statusTone(p.status)}>{p.status}</Badge></td>
                <td className="td">{p.reconciled ? <Badge tone="success">Reconciled</Badge> : "No"}</td>
                <td className="td text-right">
                  <div className="flex justify-end gap-1.5">
                    {canApprove && p.status === "PENDING_VERIFICATION" && (
                      <form action={async () => { "use server"; await confirmPaymentAction(p.id); }}>
                        <button type="submit" className="rounded border border-success/40 px-2 py-1 text-[11px] text-success hover:bg-success/10">Confirm</button>
                      </form>
                    )}
                    {canApprove && p.status === "CONFIRMED" && !p.reconciled && (
                      <form action={async () => { "use server"; await reconcilePaymentAction(p.id); }}>
                        <button type="submit" className="rounded border border-border px-2 py-1 text-[11px] hover:bg-surface-2">Reconcile</button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {payments.length === 0 && <tr><td colSpan={7} className="td text-center text-muted py-6">No payments recorded yet.</td></tr>}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <h2 className="mb-3">Client Funds Ledger ({funds.length})</h2>
          {funds.length === 0 ? <p className="text-[13px] text-muted">No client fund transactions recorded.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {funds.map((f) => (
                <div key={f.id} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-medium">{clientMap[f.clientId] || "Client"} · {f.description}</p>
                    <p className="text-[12px] text-muted">{fmtDate(f.date)} · {f.kind}</p>
                  </div>
                  <Badge tone={f.kind === "DEPOSIT" ? "success" : "warning"}>{fmtMoney(f.amount, f.currency)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
        {can(ctx, "finance", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Record Client Fund Entry</h2>
            <form action={async (fd) => { "use server"; await addClientFundAction(null, fd); }} className="space-y-3">
              <Field label="Client" required><select name="clientId" required className="input"><option value="">Select...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
              <Field label="Type"><select name="kind" className="input"><option value="DEPOSIT">Deposit</option><option value="WITHDRAWAL">Withdrawal</option><option value="TRANSFER_TO_OFFICE">Transfer to Office</option><option value="REFUND">Refund</option></select></Field>
              <Field label="Amount" required><input name="amount" type="number" step="0.01" required className="input" /></Field>
              <Field label="Currency"><select name="currency" className="input"><option>AUD</option><option>NPR</option></select></Field>
              <Field label="Description" required><input name="description" required className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Record Entry</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
