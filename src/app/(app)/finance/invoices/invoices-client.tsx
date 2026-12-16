"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Receipt } from "lucide-react";
import { createInvoiceAction } from "@/server/actions/finance";
import { useAction } from "@/components/action-form";
import { Badge, Button, Card, EmptyState, Field, Modal } from "@/components/ui";
import { fmtDate, fmtMoney, statusTone } from "@/lib/utils";

type InvRow = {
  id: string; number: string; clientId: string; currency: string; status: string;
  issueDate: Date; dueDate: Date; total: unknown; paid: unknown; credited: unknown;
};

export function InvoicesClient({ invoices, clients, cases, defaultTaxRate, defaultCurrency, openNew, canCreate }: {
  invoices: InvRow[];
  clients: { id: string; firstName: string; lastName: string; number: string }[];
  cases: { id: string; number: string; subclassCode: string }[];
  defaultTaxRate: number; defaultCurrency: string; openNew: boolean; canCreate: boolean;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = React.useState(openNew);
  const [items, setItems] = React.useState([
    { description: "Migration Consultation / Professional Fee", category: "PROFESSIONAL", quantity: "1", unitPrice: "1500.00", taxRate: String(defaultTaxRate) },
  ]);

  const { formAction, pending } = useAction(createInvoiceAction, {
    onSuccess: (d) => {
      setModalOpen(false);
      if (d?.id) router.push(`/finance/invoices/${d.id}`);
      else router.refresh();
    },
  });

  const clientMap = React.useMemo(() => Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`])), [clients]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {canCreate && <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Invoice</Button>}
      </div>

      {invoices.length === 0 ? (
        <EmptyState icon={Receipt} title="No invoices yet" body="Create a tax invoice for a client." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-surface-2/60">
              <tr><th className="th">Invoice</th><th className="th">Client</th><th className="th">Issue / Due</th><th className="th">Total</th><th className="th">Paid</th><th className="th">Status</th><th className="th text-right">PDF</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((i) => (
                <tr key={i.id} className="hover:bg-surface-2/40">
                  <td className="td"><Link href={`/finance/invoices/${i.id}`} className="font-mono font-medium text-primary hover:underline">{i.number}</Link></td>
                  <td className="td">{clientMap[i.clientId] || "Client"}</td>
                  <td className="td text-[12px] text-muted">{fmtDate(i.issueDate)} → {fmtDate(i.dueDate)}</td>
                  <td className="td font-medium">{fmtMoney(i.total, i.currency)}</td>
                  <td className="td text-muted">{fmtMoney(i.paid, i.currency)}</td>
                  <td className="td"><Badge tone={statusTone(i.status)}>{i.status}</Badge></td>
                  <td className="td text-right"><a href={`/api/invoices/${i.id}/pdf`} className="link text-[12px]">Download PDF</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={modalOpen} onOpenChange={setModalOpen} title="Create Invoice" wide>
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="itemsJson" value={JSON.stringify(items)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Client" required>
              <select name="clientId" required className="input">
                <option value="">Select client...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.number})</option>)}
              </select>
            </Field>
            <Field label="Visa Case">
              <select name="caseId" className="input">
                <option value="">Optional...</option>
                {cases.map((c) => <option key={c.id} value={c.id}>{c.number} (Subclass {c.subclassCode})</option>)}
              </select>
            </Field>
            <Field label="Currency"><select name="currency" defaultValue={defaultCurrency} className="input"><option>AUD</option><option>NPR</option></select></Field>
            <Field label="Due Date"><input name="dueDate" type="date" className="input" /></Field>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium">Line Items</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, { description: "", category: "PROFESSIONAL", quantity: "1", unitPrice: "0.00", taxRate: String(defaultTaxRate) }])}>
                + Add Line
              </Button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-12">
                <input value={it.description} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))} placeholder="Description" required className="input sm:col-span-5" />
                <select value={it.category} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, category: e.target.value } : x))} className="input sm:col-span-2">
                  <option value="PROFESSIONAL">Prof. Fee</option><option value="GOVERNMENT">Gov. Charge</option><option value="THIRD_PARTY">3rd Party</option>
                </select>
                <input value={it.quantity} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, quantity: e.target.value } : x))} type="number" step="1" min="1" className="input sm:col-span-1" />
                <input value={it.unitPrice} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, unitPrice: e.target.value } : x))} type="number" step="0.01" className="input sm:col-span-2" />
                <input value={it.taxRate} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, taxRate: e.target.value } : x))} type="number" step="0.1" placeholder="Tax%" className="input sm:col-span-2" />
              </div>
            ))}
          </div>

          <Field label="Discount"><input name="discount" type="number" step="0.01" defaultValue="0" className="input !w-40" /></Field>
          <Field label="Notes"><textarea name="notes" className="input" /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={pending}>Create Invoice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
