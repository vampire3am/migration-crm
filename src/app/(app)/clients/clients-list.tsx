"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, Users } from "lucide-react";
import { createClientAction } from "@/server/actions/clients";
import { useAction } from "@/components/action-form";
import { Badge, Button, Card, EmptyState, Field, Modal } from "@/components/ui";
import { daysUntil, fmtDate } from "@/lib/utils";

type ClientRow = {
  id: string; number: string; firstName: string; lastName: string; email: string | null; phone: string | null;
  nationality: string | null; currentVisa: string | null; visaExpiry: Date | null; assignedAgentId: string | null;
};

export function ClientsList({ clients, staff, initialQ, openNew, canCreate }: {
  clients: ClientRow[]; staff: { id: string; name: string }[]; initialQ: string; openNew: boolean; canCreate: boolean;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = React.useState(openNew);
  const { formAction, pending, errors } = useAction(createClientAction, {
    onSuccess: (d) => {
      setModalOpen(false);
      if (d?.id) router.push(`/clients/${d.id}`);
      else router.refresh();
    },
  });
  const staffMap = React.useMemo(() => Object.fromEntries(staff.map((s) => [s.id, s.name])), [staff]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form method="GET" className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
            <input name="q" defaultValue={initialQ} placeholder="Search clients..." className="input !w-64 pl-8" />
          </div>
          <Button type="submit" variant="outline">Search</Button>
        </form>
        {canCreate && <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Client</Button>}
      </div>

      {clients.length === 0 ? (
        <EmptyState icon={Users} title="No clients yet" body="Add a client profile or convert an existing lead." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-surface-2/60">
              <tr>
                <th className="th">Client</th>
                <th className="th">Contact</th>
                <th className="th">Nationality</th>
                <th className="th">Current Visa</th>
                <th className="th">Visa Expiry</th>
                <th className="th">Assigned Agent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((c) => {
                const days = daysUntil(c.visaExpiry);
                return (
                  <tr key={c.id} className="hover:bg-surface-2/40">
                    <td className="td">
                      <Link href={`/clients/${c.id}`} className="font-medium text-primary hover:underline">
                        {c.firstName} {c.lastName}
                      </Link>
                      <p className="text-[11px] font-mono text-muted">{c.number}</p>
                    </td>
                    <td className="td">
                      <p>{c.email || "—"}</p>
                      <p className="text-[12px] text-muted">{c.phone || "—"}</p>
                    </td>
                    <td className="td text-muted">{c.nationality || "—"}</td>
                    <td className="td">{c.currentVisa ? <Badge tone="info">{c.currentVisa}</Badge> : "—"}</td>
                    <td className="td">
                      {c.visaExpiry ? (
                        <Badge tone={days !== null && days <= 30 ? "danger" : "neutral"}>{fmtDate(c.visaExpiry)}</Badge>
                      ) : "—"}
                    </td>
                    <td className="td text-muted">{c.assignedAgentId ? staffMap[c.assignedAgentId] || "—" : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={modalOpen} onOpenChange={setModalOpen} title="New Client" wide>
        <form action={formAction} className="grid gap-3 sm:grid-cols-2">
          <Field label="First Name" error={errors?.firstName} required><input name="firstName" required className="input" /></Field>
          <Field label="Last Name" error={errors?.lastName} required><input name="lastName" required className="input" /></Field>
          <Field label="Email" error={errors?.email}><input name="email" type="email" className="input" /></Field>
          <Field label="Phone"><input name="phone" className="input" /></Field>
          <Field label="Date of Birth"><input name="dateOfBirth" type="date" className="input" /></Field>
          <Field label="Nationality"><input name="nationality" className="input" /></Field>
          <Field label="Current Visa"><input name="currentVisa" className="input" placeholder="e.g. Subclass 500" /></Field>
          <Field label="Visa Expiry"><input name="visaExpiry" type="date" className="input" /></Field>
          <Field label="Assigned Agent">
            <select name="assignedAgentId" className="input">
              <option value="">Current user</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-[13px]">
            <input type="checkbox" name="inAustralia" className="h-4 w-4" /> Currently in Australia
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={pending}>Create Client</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
