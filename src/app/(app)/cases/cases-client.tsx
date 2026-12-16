"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, Kanban, List, Plus, Search } from "lucide-react";
import { createCaseAction } from "@/server/actions/cases";
import { useAction } from "@/components/action-form";
import { Badge, Button, Card, EmptyState, Field, Modal } from "@/components/ui";
import { fmtDate, statusTone } from "@/lib/utils";

type CaseRow = {
  id: string; number: string; subclassCode: string; stream: string | null; stage: string; priority: string;
  agentId: string | null; lodgedAt: Date | null; updatedAt: Date;
  client: { id: string; number: string; firstName: string; lastName: string };
};

export function CasesClient({
  cases, stages, subclasses, clients, staff, view, initialQ, initialStage, openNew, defaultClientId, canCreate,
}: {
  cases: CaseRow[]; stages: string[]; subclasses: { code: string; name: string; category: string }[];
  clients: { id: string; number: string; firstName: string; lastName: string }[];
  staff: { id: string; name: string }[];
  view: "table" | "kanban"; initialQ: string; initialStage: string; openNew: boolean; defaultClientId: string; canCreate: boolean;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = React.useState(openNew);
  const { formAction, pending } = useAction(createCaseAction, {
    onSuccess: (d) => {
      setModalOpen(false);
      if (d?.id) router.push(`/cases/${d.id}`);
      else router.refresh();
    },
  });
  const staffMap = React.useMemo(() => Object.fromEntries(staff.map((s) => [s.id, s.name])), [staff]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form method="GET" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
            <input name="q" defaultValue={initialQ} placeholder="Search cases, client, TRN..." className="input !w-60 pl-8" />
          </div>
          <select name="stage" defaultValue={initialStage} className="input !w-48">
            <option value="">All stages</option>
            {stages.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <Button type="submit" variant="outline">Filter</Button>
        </form>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
            <Link href="/cases?view=table" className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[12px] ${view === "table" ? "bg-surface-2 font-medium" : "text-muted"}`}>
              <List className="h-3.5 w-3.5" /> Table
            </Link>
            <Link href="/cases?view=kanban" className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[12px] ${view === "kanban" ? "bg-surface-2 font-medium" : "text-muted"}`}>
              <Kanban className="h-3.5 w-3.5" /> Kanban
            </Link>
          </div>
          {canCreate && <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Case</Button>}
        </div>
      </div>

      {cases.length === 0 ? (
        <EmptyState icon={Briefcase} title="No visa cases" body="Create a visa case for a client to start tracking stages, checklists, and lodgement." />
      ) : view === "table" ? (
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-surface-2/60">
              <tr>
                <th className="th">Case</th>
                <th className="th">Client</th>
                <th className="th">Visa Subclass</th>
                <th className="th">Stage</th>
                <th className="th">Priority</th>
                <th className="th">Agent</th>
                <th className="th">Lodged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {cases.map((c) => (
                <tr key={c.id} className="hover:bg-surface-2/40">
                  <td className="td">
                    <Link href={`/cases/${c.id}`} className="font-mono font-medium text-primary hover:underline">{c.number}</Link>
                  </td>
                  <td className="td">
                    <Link href={`/clients/${c.client.id}`} className="hover:underline">{c.client.firstName} {c.client.lastName}</Link>
                  </td>
                  <td className="td">Subclass {c.subclassCode}{c.stream ? ` · ${c.stream}` : ""}</td>
                  <td className="td"><Badge tone={statusTone(c.stage)}>{c.stage}</Badge></td>
                  <td className="td"><Badge tone={statusTone(c.priority)}>{c.priority}</Badge></td>
                  <td className="td text-muted">{c.agentId ? staffMap[c.agentId] || "—" : "—"}</td>
                  <td className="td text-muted">{fmtDate(c.lodgedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {stages.map((stage) => {
            const items = cases.filter((c) => c.stage === stage);
            return (
              <div key={stage} className="w-64 shrink-0 rounded-lg border border-border bg-surface-2/50 p-2.5">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[12px] font-semibold text-fg">{stage}</span>
                  <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] text-muted">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((c) => (
                    <Link key={c.id} href={`/cases/${c.id}`} className="block card p-2.5 text-[12px] hover:border-primary/50">
                      <p className="font-mono font-medium text-primary">{c.number}</p>
                      <p className="font-medium text-fg">{c.client.firstName} {c.client.lastName}</p>
                      <p className="text-[11px] text-muted">Subclass {c.subclassCode}</p>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onOpenChange={setModalOpen} title="New Visa Case" wide>
        <form action={formAction} className="grid gap-3 sm:grid-cols-2">
          <Field label="Client" required className="sm:col-span-2">
            <select name="clientId" defaultValue={defaultClientId} required className="input">
              <option value="">Select client...</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.number})</option>)}
            </select>
          </Field>
          <Field label="Visa Subclass" required>
            <select name="subclassCode" required className="input">
              {subclasses.map((s) => <option key={s.code} value={s.code}>{s.code} – {s.name}</option>)}
            </select>
          </Field>
          <Field label="Stream (optional)"><input name="stream" className="input" /></Field>
          <Field label="Priority">
            <select name="priority" defaultValue="NORMAL" className="input">
              <option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option>
            </select>
          </Field>
          <Field label="Assigned Migration Agent">
            <select name="agentId" className="input">
              <option value="">Default</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Case Notes" className="sm:col-span-2"><textarea name="notes" className="input" /></Field>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={pending}>Create Case</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
