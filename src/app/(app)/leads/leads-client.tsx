"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Download, Kanban, List, Plus, Search } from "lucide-react";
import {
  addLeadActivityAction, convertLeadToClientAction, createLeadAction, updateLeadStageAction,
} from "@/server/actions/leads";
import { runAction, useAction } from "@/components/action-form";
import { Badge, Button, Card, EmptyState, Field, Modal } from "@/components/ui";
import { fmtDate, statusTone } from "@/lib/utils";

type LeadRow = {
  id: string; number: string; firstName: string; lastName: string | null; email: string | null;
  phone: string | null; nationality: string | null; source: string; stage: string;
  interestedVisa: string | null; score: number; assignedToId: string | null;
  convertedClientId: string | null; createdAt: Date;
};

export function LeadsClient({
  leads, stages, staff, partners, view, initialQ, initialStage, openNew, canCreate, canEdit, canConvert, publicEnquiryUrl,
}: {
  leads: LeadRow[]; stages: string[]; staff: { id: string; name: string }[]; partners: { id: string; name: string }[];
  view: "table" | "kanban"; initialQ: string; initialStage: string; openNew: boolean;
  canCreate: boolean; canEdit: boolean; canConvert: boolean; publicEnquiryUrl: string | null;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = React.useState(openNew);
  const [noteLead, setNoteLead] = React.useState<LeadRow | null>(null);
  const { formAction, pending, errors } = useAction(createLeadAction, {
    onSuccess: () => { setModalOpen(false); router.refresh(); },
  });
  const noteAction = useAction(addLeadActivityAction, {
    onSuccess: () => { setNoteLead(null); router.refresh(); },
  });

  const staffMap = React.useMemo(() => Object.fromEntries(staff.map((s) => [s.id, s.name])), [staff]);

  async function handleConvert(id: string) {
    const res = await runAction(() => convertLeadToClientAction(id), "Lead converted to client.");
    if (res.ok && res.data?.clientId) router.push(`/clients/${res.data.clientId}`);
  }

  function exportCsv() {
    const header = ["Number", "First Name", "Last Name", "Email", "Phone", "Source", "Stage", "Visa", "Score"];
    const rows = leads.map((l) => [l.number, l.firstName, l.lastName || "", l.email || "", l.phone || "", l.source, l.stage, l.interestedVisa || "", String(l.score)]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "leads.csv";
    a.click();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form method="GET" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
            <input name="q" defaultValue={initialQ} placeholder="Search leads..." className="input !w-56 pl-8" />
          </div>
          <select name="stage" defaultValue={initialStage} className="input !w-44">
            <option value="">All stages</option>
            {stages.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <Button type="submit" variant="outline">Filter</Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {publicEnquiryUrl && (
            <Link href={publicEnquiryUrl} target="_blank" className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-[12px] font-medium hover:bg-surface-2">
              Public Enquiry Form
            </Link>
          )}
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
            <Link href={`/leads?view=table${initialQ ? `&q=${encodeURIComponent(initialQ)}` : ""}`} className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[12px] ${view === "table" ? "bg-surface-2 font-medium" : "text-muted"}`}>
              <List className="h-3.5 w-3.5" /> Table
            </Link>
            <Link href={`/leads?view=kanban${initialQ ? `&q=${encodeURIComponent(initialQ)}` : ""}`} className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[12px] ${view === "kanban" ? "bg-surface-2 font-medium" : "text-muted"}`}>
              <Kanban className="h-3.5 w-3.5" /> Kanban
            </Link>
          </div>
          <Button variant="outline" size="sm" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> CSV</Button>
          {canCreate && <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Lead</Button>}
        </div>
      </div>

      {leads.length === 0 ? (
        <EmptyState title="No leads found" body="Create a new enquiry or share your public enquiry form to start capturing leads." />
      ) : view === "table" ? (
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-surface-2/60">
              <tr>
                <th className="th">Lead</th>
                <th className="th">Contact</th>
                <th className="th">Visa / Source</th>
                <th className="th">Score</th>
                <th className="th">Stage</th>
                <th className="th">Assigned</th>
                <th className="th">Created</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-surface-2/40">
                  <td className="td">
                    <p className="font-medium text-fg">{l.firstName} {l.lastName}</p>
                    <p className="text-[11px] font-mono text-muted">{l.number}</p>
                  </td>
                  <td className="td">
                    <p className="text-fg">{l.email || "—"}</p>
                    <p className="text-[12px] text-muted">{l.phone || "—"}</p>
                  </td>
                  <td className="td">
                    <p className="text-fg">{l.interestedVisa ? `Subclass ${l.interestedVisa}` : "General"}</p>
                    <p className="text-[12px] text-muted">{l.source}</p>
                  </td>
                  <td className="td"><Badge tone={l.score >= 60 ? "success" : "neutral"}>{l.score}/100</Badge></td>
                  <td className="td">
                    {canEdit ? (
                      <select
                        value={l.stage}
                        onChange={async (e) => {
                          await runAction(() => updateLeadStageAction(l.id, e.target.value), "Stage updated.");
                          router.refresh();
                        }}
                        className="h-7 rounded border border-border bg-surface px-2 text-[12px]"
                      >
                        {stages.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    ) : (
                      <Badge tone={statusTone(l.stage)}>{l.stage}</Badge>
                    )}
                  </td>
                  <td className="td text-muted">{l.assignedToId ? staffMap[l.assignedToId] || "—" : "—"}</td>
                  <td className="td text-muted">{fmtDate(l.createdAt)}</td>
                  <td className="td text-right">
                    <div className="flex justify-end gap-1.5">
                      {canEdit && <Button variant="ghost" size="sm" onClick={() => setNoteLead(l)}>Log Note</Button>}
                      {l.convertedClientId ? (
                        <Link href={`/clients/${l.convertedClientId}`} className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-[12px] text-primary hover:bg-surface-2">
                          Client <ArrowRight className="h-3 w-3" />
                        </Link>
                      ) : canConvert && (
                        <Button variant="outline" size="sm" onClick={() => handleConvert(l.id)}>Convert</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {stages.map((stage) => {
            const items = leads.filter((l) => l.stage === stage);
            return (
              <div key={stage} className="w-64 shrink-0 rounded-lg border border-border bg-surface-2/50 p-2.5">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[12px] font-semibold text-fg">{stage}</span>
                  <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] text-muted">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((l) => (
                    <Card key={l.id} className="p-2.5 text-[12px]">
                      <p className="font-medium text-fg">{l.firstName} {l.lastName}</p>
                      <p className="text-[11px] text-muted">{l.number} · {l.interestedVisa ? `Subclass ${l.interestedVisa}` : l.source}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <Badge tone="neutral">{l.score} pts</Badge>
                        {!l.convertedClientId && canConvert && (
                          <button type="button" onClick={() => handleConvert(l.id)} className="text-[11px] font-medium text-primary hover:underline">
                            Convert
                          </button>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onOpenChange={setModalOpen} title="New Lead" wide>
        <form action={formAction} className="grid gap-3 sm:grid-cols-2">
          <Field label="First Name" error={errors?.firstName} required><input name="firstName" required className="input" /></Field>
          <Field label="Last Name" error={errors?.lastName}><input name="lastName" className="input" /></Field>
          <Field label="Email" error={errors?.email}><input name="email" type="email" className="input" /></Field>
          <Field label="Phone" error={errors?.phone}><input name="phone" className="input" /></Field>
          <Field label="Nationality"><input name="nationality" className="input" /></Field>
          <Field label="Lead Source">
            <select name="source" className="input">
              <option>Website</option><option>Walk-in</option><option>Referral</option><option>Phone</option><option>Social Media</option><option>Partner</option>
            </select>
          </Field>
          <Field label="Interested Visa Subclass"><input name="interestedVisa" className="input" placeholder="e.g. 189, 482, 500" /></Field>
          <Field label="Assigned To">
            <select name="assignedToId" className="input">
              <option value="">Current user</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          {partners.length > 0 && (
            <Field label="Referral Partner">
              <select name="referralPartnerId" className="input">
                <option value="">None</option>
                {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Next Follow-up"><input name="nextFollowUpAt" type="date" className="input" /></Field>
          <Field label="Enquiry Details" className="sm:col-span-2"><textarea name="message" className="input" /></Field>
          <label className="sm:col-span-2 flex items-center gap-2 text-[12px] text-muted">
            <input type="checkbox" name="allowDuplicate" value="1" /> Allow creating even if email/phone matches an existing lead
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={pending}>Create Lead</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!noteLead} onOpenChange={(v) => !v && setNoteLead(null)} title={`Log Activity – ${noteLead?.firstName || ""}`}>
        <form action={noteAction.formAction} className="space-y-3">
          <input type="hidden" name="leadId" value={noteLead?.id || ""} />
          <Field label="Type">
            <select name="kind" className="input">
              <option value="NOTE">Note</option><option value="CALL">Call Log</option><option value="EMAIL">Email</option><option value="MEETING">Meeting</option>
            </select>
          </Field>
          <Field label="Subject" required><input name="subject" required className="input" /></Field>
          <Field label="Details"><textarea name="body" className="input" /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNoteLead(null)}>Cancel</Button>
            <Button type="submit" loading={noteAction.pending}>Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
