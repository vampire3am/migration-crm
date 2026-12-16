"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addClientNoteAction, addEducationAction, addEmploymentAction, addEnglishTestAction,
  addPassportAction, inviteClientPortalAction, linkFamilyMemberAction, updateClientAction,
} from "@/server/actions/clients";
import { runAction, useAction } from "@/components/action-form";
import { Badge, Button, Card, Field } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtMoney, toDateInput, statusTone } from "@/lib/utils";

const TABS = [
  "Overview", "Personal", "Family", "Education", "Employment", "English Tests",
  "Cases", "Documents", "Assessments", "Tasks", "Appointments", "Finance", "Agreements", "Activity",
] as const;

export function ClientTabs({
  client, documents, assessments, tasks, appointments, invoices, agreements, activities, staff, portalUser, otherClients, canEdit,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any; documents: any[]; assessments: any[]; tasks: any[]; appointments: any[]; invoices: any[]; agreements: any[]; activities: any[];
  staff: { id: string; name: string }[];
  portalUser: { id: string; email: string; status: string; lastLoginAt: Date | null } | null;
  otherClients: { id: string; number: string; firstName: string; lastName: string }[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<(typeof TABS)[number]>("Overview");
  const [inviteLink, setInviteLink] = React.useState<string | null>(null);

  const updateAct = useAction(updateClientAction, { onSuccess: () => router.refresh() });
  const passAct = useAction(addPassportAction, { onSuccess: () => router.refresh() });
  const eduAct = useAction(addEducationAction, { onSuccess: () => router.refresh() });
  const empAct = useAction(addEmploymentAction, { onSuccess: () => router.refresh() });
  const engAct = useAction(addEnglishTestAction, { onSuccess: () => router.refresh() });
  const famAct = useAction(linkFamilyMemberAction, { onSuccess: () => router.refresh() });
  const noteAct = useAction(addClientNoteAction, { onSuccess: () => router.refresh() });

  async function handlePortalInvite() {
    const res = await runAction(() => inviteClientPortalAction(client.id), "Portal invitation created.");
    if (res.ok && res.data?.inviteUrl) setInviteLink(res.data.inviteUrl);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1 overflow-x-auto border-b border-border pb-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${tab === t ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface-2 hover:text-fg"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-4 lg:col-span-2 space-y-3">
            <h2>Summary</h2>
            <div className="grid gap-3 sm:grid-cols-2 text-[13px]">
              <div><span className="text-muted">Email:</span> <span className="font-medium">{client.email || "—"}</span></div>
              <div><span className="text-muted">Phone:</span> <span className="font-medium">{client.phone || "—"}</span></div>
              <div><span className="text-muted">DOB:</span> <span className="font-medium">{fmtDate(client.dateOfBirth)}</span></div>
              <div><span className="text-muted">Location:</span> <span className="font-medium">{client.inAustralia ? "In Australia" : "Offshore"}</span></div>
              <div><span className="text-muted">Current Visa:</span> <span className="font-medium">{client.currentVisa || "—"}</span></div>
              <div><span className="text-muted">Visa Expiry:</span> <span className="font-medium">{fmtDate(client.visaExpiry)}</span></div>
              <div><span className="text-muted">Occupation:</span> <span className="font-medium">{client.occupationCode || "—"}</span></div>
              <div><span className="text-muted">Cases:</span> <span className="font-medium">{client.cases.length}</span></div>
            </div>
            {client.internalNotes && (
              <div className="rounded-md border border-border bg-surface-2/50 p-3 text-[13px]">
                <p className="text-[11px] font-semibold uppercase text-muted">Internal Notes</p>
                <p className="mt-1 whitespace-pre-wrap">{client.internalNotes}</p>
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-3">
            <h2>Client Portal Access</h2>
            {portalUser ? (
              <div className="space-y-1 text-[13px]">
                <p>Status: <Badge tone={statusTone(portalUser.status)}>{portalUser.status}</Badge></p>
                <p className="text-muted">Login: {portalUser.email}</p>
                <p className="text-muted">Last login: {fmtDateTime(portalUser.lastLoginAt)}</p>
              </div>
            ) : (
              <p className="text-[13px] text-muted">Client does not have portal login yet.</p>
            )}
            {canEdit && (
              <Button variant="outline" size="sm" onClick={handlePortalInvite}>
                {portalUser ? "Regenerate Invite Link" : "Invite to Client Portal"}
              </Button>
            )}
            {inviteLink && (
              <div className="rounded border border-border bg-surface-2 p-2 text-[11px] break-all">
                <p className="font-medium text-fg mb-1">Portal Invite Link (valid 7 days):</p>
                <code>{inviteLink}</code>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "Personal" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3">Personal & Visa Details</h2>
            <form action={updateAct.formAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={client.id} />
              <Field label="First Name" required><input name="firstName" defaultValue={client.firstName} required className="input" /></Field>
              <Field label="Last Name" required><input name="lastName" defaultValue={client.lastName} required className="input" /></Field>
              <Field label="Email"><input name="email" type="email" defaultValue={client.email || ""} className="input" /></Field>
              <Field label="Phone"><input name="phone" defaultValue={client.phone || ""} className="input" /></Field>
              <Field label="Date of Birth"><input name="dateOfBirth" type="date" defaultValue={toDateInput(client.dateOfBirth)} className="input" /></Field>
              <Field label="Nationality"><input name="nationality" defaultValue={client.nationality || ""} className="input" /></Field>
              <Field label="Current Visa"><input name="currentVisa" defaultValue={client.currentVisa || ""} className="input" /></Field>
              <Field label="Visa Expiry"><input name="visaExpiry" type="date" defaultValue={toDateInput(client.visaExpiry)} className="input" /></Field>
              <Field label="Occupation Code"><input name="occupationCode" defaultValue={client.occupationCode || ""} className="input" /></Field>
              <Field label="Assigned Agent">
                <select name="assignedAgentId" defaultValue={client.assignedAgentId || ""} className="input">
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <label className="sm:col-span-2 flex items-center gap-2 text-[13px]">
                <input type="checkbox" name="inAustralia" defaultChecked={client.inAustralia} /> Currently in Australia
              </label>
              <Field label="Internal Notes" className="sm:col-span-2"><textarea name="internalNotes" defaultValue={client.internalNotes || ""} className="input" /></Field>
              {canEdit && <div className="sm:col-span-2"><Button type="submit" loading={updateAct.pending}>Save Changes</Button></div>}
            </form>
          </Card>

          <Card className="p-4 space-y-4">
            <h2>Passports</h2>
            {client.passports.length === 0 ? <p className="text-[13px] text-muted">No passports recorded.</p> : (
              <div className="divide-y divide-border text-[13px]">
                {client.passports.map((p: { id: string; number: string; country: string; expiryDate: Date | null }) => (
                  <div key={p.id} className="flex justify-between py-2">
                    <span className="font-mono font-medium">{p.number} ({p.country})</span>
                    <span className="text-muted">Exp: {fmtDate(p.expiryDate)}</span>
                  </div>
                ))}
              </div>
            )}
            {canEdit && (
              <form action={passAct.formAction} className="grid gap-2 border-t border-border pt-3 sm:grid-cols-2">
                <input type="hidden" name="clientId" value={client.id} />
                <Field label="Passport Number" required><input name="number" required className="input" /></Field>
                <Field label="Country" required><input name="country" required className="input" /></Field>
                <Field label="Issue Date"><input name="issueDate" type="date" className="input" /></Field>
                <Field label="Expiry Date"><input name="expiryDate" type="date" className="input" /></Field>
                <div className="sm:col-span-2"><Button type="submit" size="sm" loading={passAct.pending}>Add Passport</Button></div>
              </form>
            )}
          </Card>
        </div>
      )}

      {tab === "Family" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3">Linked Family Members</h2>
            {client.relationsFrom.length === 0 ? <p className="text-[13px] text-muted">No family members linked.</p> : (
              <div className="divide-y divide-border text-[13px]">
                {client.relationsFrom.map((r: { id: string; relationship: string; isDependant: boolean; related: { id: string; number: string; firstName: string; lastName: string } }) => (
                  <div key={r.id} className="flex items-center justify-between py-2">
                    <Link href={`/clients/${r.related.id}`} className="font-medium text-primary hover:underline">
                      {r.related.firstName} {r.related.lastName} ({r.related.number})
                    </Link>
                    <div className="flex gap-1.5">
                      <Badge>{r.relationship}</Badge>
                      {r.isDependant && <Badge tone="info">Dependant</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          {canEdit && (
            <Card className="p-4">
              <h2 className="mb-3">Link Family Member</h2>
              <form action={famAct.formAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="clientId" value={client.id} />
                <Field label="Relationship" required>
                  <select name="relationship" className="input">
                    <option value="PARTNER">Partner</option><option value="CHILD">Child</option><option value="PARENT">Parent</option><option value="SIBLING">Sibling</option><option value="OTHER">Other</option>
                  </select>
                </Field>
                <Field label="Existing Client (optional)" className="sm:col-span-2">
                  <select name="relatedId" className="input">
                    <option value="">Create new client record below</option>
                    {otherClients.map((o) => <option key={o.id} value={o.id}>{o.firstName} {o.lastName} ({o.number})</option>)}
                  </select>
                </Field>
                <Field label="First Name (if new)"><input name="firstName" className="input" /></Field>
                <Field label="Last Name (if new)"><input name="lastName" className="input" /></Field>
                <Field label="DOB (if new)"><input name="dateOfBirth" type="date" className="input" /></Field>
                <label className="flex items-center gap-2 self-end pb-2 text-[13px]">
                  <input type="checkbox" name="isDependant" /> Dependant applicant
                </label>
                <div className="sm:col-span-2"><Button type="submit" size="sm" loading={famAct.pending}>Link Family Member</Button></div>
              </form>
            </Card>
          )}
        </div>
      )}

      {tab === "Education" && (
        <Card className="p-4 space-y-4">
          <h2>Education History</h2>
          {client.education.map((e: { id: string; qualification: string; institution: string; country: string | null; endDate: Date | null; inAustralia: boolean }) => (
            <div key={e.id} className="flex justify-between border-b border-border pb-2 text-[13px]">
              <div><p className="font-medium">{e.qualification}</p><p className="text-muted">{e.institution} {e.country ? `· ${e.country}` : ""}</p></div>
              <div className="text-right">{e.inAustralia && <Badge tone="info">Australian Study</Badge>}<p className="text-muted">{fmtDate(e.endDate)}</p></div>
            </div>
          ))}
          {canEdit && (
            <form action={eduAct.formAction} className="grid gap-2 pt-2 sm:grid-cols-3">
              <input type="hidden" name="clientId" value={client.id} />
              <Field label="Qualification" required><input name="qualification" required className="input" /></Field>
              <Field label="Institution" required><input name="institution" required className="input" /></Field>
              <Field label="Country"><input name="country" className="input" /></Field>
              <Field label="Start Date"><input name="startDate" type="date" className="input" /></Field>
              <Field label="End Date"><input name="endDate" type="date" className="input" /></Field>
              <label className="flex items-center gap-2 self-end pb-2 text-[13px]"><input type="checkbox" name="inAustralia" /> In Australia</label>
              <div className="sm:col-span-3"><Button type="submit" size="sm" loading={eduAct.pending}>Add Education</Button></div>
            </form>
          )}
        </Card>
      )}

      {tab === "Employment" && (
        <Card className="p-4 space-y-4">
          <h2>Employment History</h2>
          {client.employment.map((e: { id: string; employer: string; position: string; country: string | null; startDate: Date | null; endDate: Date | null }) => (
            <div key={e.id} className="flex justify-between border-b border-border pb-2 text-[13px]">
              <div><p className="font-medium">{e.position}</p><p className="text-muted">{e.employer} {e.country ? `· ${e.country}` : ""}</p></div>
              <span className="text-muted">{fmtDate(e.startDate)} – {e.endDate ? fmtDate(e.endDate) : "Current"}</span>
            </div>
          ))}
          {canEdit && (
            <form action={empAct.formAction} className="grid gap-2 pt-2 sm:grid-cols-3">
              <input type="hidden" name="clientId" value={client.id} />
              <Field label="Employer" required><input name="employer" required className="input" /></Field>
              <Field label="Position" required><input name="position" required className="input" /></Field>
              <Field label="Country"><input name="country" className="input" /></Field>
              <Field label="Start Date"><input name="startDate" type="date" className="input" /></Field>
              <Field label="End Date"><input name="endDate" type="date" className="input" /></Field>
              <label className="flex items-center gap-2 self-end pb-2 text-[13px]"><input type="checkbox" name="inAustralia" /> In Australia</label>
              <div className="sm:col-span-3"><Button type="submit" size="sm" loading={empAct.pending}>Add Employment</Button></div>
            </form>
          )}
        </Card>
      )}

      {tab === "English Tests" && (
        <Card className="p-4 space-y-4">
          <h2>English Language Tests</h2>
          {client.englishTests.map((t: { id: string; testType: string; overall: unknown; listening: unknown; reading: unknown; writing: unknown; speaking: unknown; expiryDate: Date | null }) => (
            <div key={t.id} className="flex justify-between border-b border-border pb-2 text-[13px]">
              <div><p className="font-medium">{t.testType} (Overall: {String(t.overall ?? "—")})</p><p className="text-muted">L:{String(t.listening ?? "-")} R:{String(t.reading ?? "-")} W:{String(t.writing ?? "-")} S:{String(t.speaking ?? "-")}</p></div>
              <span className="text-muted">Exp: {fmtDate(t.expiryDate)}</span>
            </div>
          ))}
          {canEdit && (
            <form action={engAct.formAction} className="grid gap-2 pt-2 sm:grid-cols-4">
              <input type="hidden" name="clientId" value={client.id} />
              <Field label="Test Type" required><select name="testType" className="input"><option>IELTS</option><option>PTE Academic</option><option>OET</option><option>TOEFL iBT</option><option>CAE</option></select></Field>
              <Field label="Overall"><input name="overall" type="number" step="0.5" className="input" /></Field>
              <Field label="Test Date"><input name="testDate" type="date" className="input" /></Field>
              <Field label="Expiry Date"><input name="expiryDate" type="date" className="input" /></Field>
              <Field label="Listening"><input name="listening" type="number" step="0.5" className="input" /></Field>
              <Field label="Reading"><input name="reading" type="number" step="0.5" className="input" /></Field>
              <Field label="Writing"><input name="writing" type="number" step="0.5" className="input" /></Field>
              <Field label="Speaking"><input name="speaking" type="number" step="0.5" className="input" /></Field>
              <div className="sm:col-span-4"><Button type="submit" size="sm" loading={engAct.pending}>Add English Test</Button></div>
            </form>
          )}
        </Card>
      )}

      {tab === "Cases" && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>Visa Cases</h2>
            <Link href={`/cases?new=1&clientId=${client.id}`} className="link text-[13px]">+ New Case</Link>
          </div>
          {client.cases.length === 0 ? <p className="text-[13px] text-muted">No visa cases yet.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {client.cases.map((c: { id: string; number: string; subclassCode: string; stage: string; createdAt: Date }) => (
                <Link key={c.id} href={`/cases/${c.id}`} className="flex items-center justify-between py-2 hover:bg-surface-2 px-1 rounded">
                  <span className="font-medium">{c.number} · Subclass {c.subclassCode}</span>
                  <Badge tone={statusTone(c.stage)}>{c.stage}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Documents" && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>Documents ({documents.length})</h2>
            <Link href={`/documents?clientId=${client.id}`} className="link text-[13px]">Manage Documents</Link>
          </div>
          {documents.length === 0 ? <p className="text-[13px] text-muted">No documents yet.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between py-2">
                  <span>{d.name} <span className="text-muted">({d.category})</span></span>
                  <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Assessments" && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2>Assessments</h2>
            <Link href={`/assessments?clientId=${client.id}`} className="link text-[13px]">Run Points Assessment</Link>
          </div>
          {assessments.length === 0 ? <p className="text-[13px] text-muted">No assessments saved.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {assessments.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2">
                  <span>{a.title}</span>
                  <Badge tone="info">{a.estimated} pts</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Tasks" && (
        <Card className="p-4">
          <h2 className="mb-3">Tasks ({tasks.length})</h2>
          {tasks.length === 0 ? <p className="text-[13px] text-muted">No tasks linked.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2">
                  <span>{t.title}</span>
                  <Badge tone={statusTone(t.status)}>{t.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Appointments" && (
        <Card className="p-4">
          <h2 className="mb-3">Appointments ({appointments.length})</h2>
          {appointments.length === 0 ? <p className="text-[13px] text-muted">No appointments.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {appointments.map((a) => (
                <div key={a.id} className="flex items-center justify-between py-2">
                  <span>{a.title}</span>
                  <span className="text-muted">{fmtDateTime(a.startAt)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Finance" && (
        <Card className="p-4">
          <h2 className="mb-3">Invoices ({invoices.length})</h2>
          {invoices.length === 0 ? <p className="text-[13px] text-muted">No invoices.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {invoices.map((i) => (
                <Link key={i.id} href={`/finance/invoices/${i.id}`} className="flex items-center justify-between py-2 hover:bg-surface-2 px-1 rounded">
                  <span className="font-mono font-medium">{i.number}</span>
                  <div className="flex items-center gap-2">
                    <span>{fmtMoney(i.total, i.currency)}</span>
                    <Badge tone={statusTone(i.status)}>{i.status}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Agreements" && (
        <Card className="p-4">
          <h2 className="mb-3">Agreements ({agreements.length})</h2>
          {agreements.length === 0 ? <p className="text-[13px] text-muted">No agreements.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {agreements.map((g) => (
                <div key={g.id} className="flex items-center justify-between py-2">
                  <span>{g.number} · {g.title}</span>
                  <Badge tone={statusTone(g.status)}>{g.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "Activity" && (
        <Card className="p-4 space-y-4">
          <h2>Activity History</h2>
          {canEdit && (
            <form action={noteAct.formAction} className="flex flex-wrap gap-2">
              <input type="hidden" name="clientId" value={client.id} />
              <select name="kind" className="input !w-32"><option value="NOTE">Note</option><option value="CALL">Call</option><option value="MEETING">Meeting</option></select>
              <input name="subject" required placeholder="Summary..." className="input !w-64" />
              <input name="body" placeholder="Details..." className="input flex-1" />
              <Button type="submit" size="sm" loading={noteAct.pending}>Add</Button>
            </form>
          )}
          <div className="divide-y divide-border text-[13px]">
            {activities.map((a) => (
              <div key={a.id} className="py-2">
                <div className="flex justify-between"><span className="font-medium">{a.subject}</span><span className="text-[11px] text-muted">{fmtDateTime(a.createdAt)}</span></div>
                {a.body && <p className="mt-0.5 text-muted">{a.body}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
