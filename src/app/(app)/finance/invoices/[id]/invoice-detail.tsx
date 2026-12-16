"use client";
import { useRouter } from "next/navigation";
import { recordPaymentAction } from "@/server/actions/finance";
import { useAction } from "@/components/action-form";
import { Badge, Button, Card, Field } from "@/components/ui";
import { fmtDate, fmtMoney, statusTone } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function InvoiceDetail({ inv, balance, canPay }: { inv: any; balance: string; canPay: boolean }) {
  const router = useRouter();
  const payAct = useAction(recordPaymentAction, { onSuccess: () => router.refresh() });

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="p-4 lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[12px] text-muted">Issue: {fmtDate(inv.issueDate)} · Due: {fmtDate(inv.dueDate)}</p>
          </div>
          <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
        </div>

        <table className="w-full border-collapse text-[13px]">
          <thead className="border-b border-border bg-surface-2/60">
            <tr><th className="th">Description</th><th className="th">Category</th><th className="th">Qty</th><th className="th">Unit Price</th><th className="th text-right">Amount</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {inv.items.map((it: { id: string; description: string; category: string; quantity: unknown; unitPrice: unknown; amount: unknown }) => (
              <tr key={it.id}>
                <td className="td">{it.description}</td>
                <td className="td text-muted">{it.category}</td>
                <td className="td">{String(it.quantity)}</td>
                <td className="td">{fmtMoney(it.unitPrice, inv.currency)}</td>
                <td className="td text-right font-medium">{fmtMoney(it.amount, inv.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto max-w-xs space-y-1 border-t border-border pt-3 text-[13px]">
          <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{fmtMoney(inv.subtotal, inv.currency)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Tax</span><span>{fmtMoney(inv.tax, inv.currency)}</span></div>
          <div className="flex justify-between font-semibold"><span>Total</span><span>{fmtMoney(inv.total, inv.currency)}</span></div>
          <div className="flex justify-between text-success"><span>Paid</span><span>{fmtMoney(inv.paid, inv.currency)}</span></div>
          <div className="flex justify-between font-semibold text-warning"><span>Balance Due</span><span>{fmtMoney(balance, inv.currency)}</span></div>
        </div>

        {inv.allocations.length > 0 && (
          <div className="border-t border-border pt-3">
            <h3 className="mb-2 text-[13px] font-semibold">Payments</h3>
            <div className="divide-y divide-border text-[13px]">
              {inv.allocations.map((al: { id: string; amount: unknown; payment: { number: string; method: string; status: string; receivedAt: Date } }) => (
                <div key={al.id} className="flex items-center justify-between py-1.5">
                  <span>{al.payment.number} · {al.payment.method} ({fmtDate(al.payment.receivedAt)})</span>
                  <div className="flex items-center gap-2">
                    <span>{fmtMoney(al.amount, inv.currency)}</span>
                    <Badge tone={statusTone(al.payment.status)}>{al.payment.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {canPay && Number(balance) > 0 && inv.status !== "VOID" && (
        <Card className="p-4 h-fit">
          <h2 className="mb-3">Record Payment</h2>
          <form action={payAct.formAction} className="space-y-3">
            <input type="hidden" name="invoiceId" value={inv.id} />
            <Field label={`Amount (${inv.currency})`} required>
              <input name="amount" type="number" step="0.01" max={balance} defaultValue={balance} required className="input" />
            </Field>
            <Field label="Method">
              <select name="method" className="input"><option value="BANK_TRANSFER">Bank Transfer</option><option value="CASH">Cash</option><option value="CARD_TERMINAL">Card Terminal</option></select>
            </Field>
            <Field label="Bank / Receipt Reference"><input name="reference" className="input" /></Field>
            <Field label="Received Date"><input name="receivedAt" type="date" className="input" /></Field>
            <label className="flex items-center gap-2 text-[12px]">
              <input type="checkbox" name="confirmNow" defaultChecked /> Confirm receipt now (verified in bank)
            </label>
            <Button type="submit" loading={payAct.pending} className="w-full">Record Payment</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
