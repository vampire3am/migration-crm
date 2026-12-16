"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge, Button, Card, Field } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtMoney, statusTone } from "@/lib/utils";

export function PortalClient({
  client, agent, cases, docs, invoices, agreements, messages, appointments, currentUserId,
  acceptAgreementAction, sendMessageAction, updateProfileAction,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any; agent: { name: string; email: string; marn: string | null } | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cases: any[]; docs: any[]; invoices: any[]; agreements: any[]; messages: any[]; appointments: any[];
  currentUserId: string;
  acceptAgreementAction: (fd: FormData) => Promise<void>;
  sendMessageAction: (fd: FormData) => Promise<void>;
  updateProfileAction: (fd: FormData) => Promise<void>;
}) {
  const router = useRouter();
  const [uploadingId, setUploadingId] = React.useState<string | null>(null);

  async function uploadDoc(docId: string, file: File) {
    setUploadingId(docId);
    try {
      const fd = new FormData();
      fd.append("documentId", docId);
      fd.append("file", file);
      const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      toast.success("Document uploaded for review.");
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploadingId(null);
    }
  }

  const pendingDocs = docs.filter((d) => ["REQUIRED", "REQUESTED", "REJECTED"].includes(d.status));
  const pendingAgreements = agreements.filter((a) => a.status === "SENT");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold">Welcome, {client.firstName}</h1>
          <p className="text-[13px] text-muted">Client ID: {client.number} {agent ? `· Assigned Agent: ${agent.name}${agent.marn ? ` (MARN ${agent.marn})` : ""}` : ""}</p>
        </div>
        <div className="flex gap-2">
          <Badge tone="info">{cases.length} Case(s)</Badge>
          {pendingDocs.length > 0 && <Badge tone="warning">{pendingDocs.length} Document(s) Needed</Badge>}
        </div>
      </div>

      {/* Cases Progress */}
      <Card className="p-4">
        <h2 className="mb-3">Application Progress</h2>
        {cases.length === 0 ? <p className="text-[13px] text-muted">No active applications yet.</p> : (
          <div className="divide-y divide-border text-[13px]">
            {cases.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">{c.number} · Subclass {c.subclassCode}</p>
                  <p className="text-[12px] text-muted">Updated {fmtDate(c.updatedAt)} {c.lodgedAt ? `· Lodged ${fmtDate(c.lodgedAt)}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(c.stage)}>{c.stage}</Badge>
                  {c.outcome && <Badge tone={statusTone(c.outcome)}>{c.outcome}</Badge>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Agreements awaiting signature */}
      {pendingAgreements.length > 0 && (
        <Card className="p-4 border-primary/40">
          <h2 className="mb-3">Service Agreements Awaiting Your Acceptance</h2>
          <div className="space-y-4">
            {pendingAgreements.map((a) => (
              <div key={a.id} className="rounded-lg border border-border p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{a.number} · {a.title}</span>
                  <a href={`/api/agreements/${a.id}/pdf`} className="link text-[12px]">Download PDF</a>
                </div>
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-surface-2 p-3 text-[12px] font-sans">{a.body}</pre>
                <form action={acceptAgreementAction} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="agreementId" value={a.id} />
                  <Field label="Type Full Name as Signature" required>
                    <input name="acceptedName" required className="input !w-64" placeholder={`${client.firstName} ${client.lastName}`} />
                  </Field>
                  <label className="flex items-center gap-2 pb-2 text-[12px]">
                    <input type="checkbox" name="consent" required /> I accept the terms of this agreement
                  </label>
                  <Button type="submit" size="sm">Accept & Sign</Button>
                </form>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Documents */}
      <Card className="p-4">
        <h2 className="mb-3">Documents ({docs.length})</h2>
        {docs.length === 0 ? <p className="text-[13px] text-muted">No documents requested yet.</p> : (
          <div className="divide-y divide-border text-[13px]">
            {docs.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-medium">{d.name}</p>
                  <p className="text-[12px] text-muted">{d.category}</p>
                  {d.rejectionReason && <p className="text-[12px] text-danger">Action needed: {d.rejectionReason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                  {d.versions[0] && (
                    <a href={`/api/documents/${d.id}/download`} className="rounded border border-border px-2 py-1 text-[11px] hover:bg-surface-2">Download</a>
                  )}
                  <label className="cursor-pointer rounded bg-primary px-2.5 py-1 text-[11px] font-medium text-white hover:bg-primary-hover">
                    {uploadingId === d.id ? "Uploading..." : "Upload"}
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.docx"
                      disabled={uploadingId === d.id}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadDoc(d.id, f); }}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Invoices & Messages */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3">Invoices ({invoices.length})</h2>
          {invoices.length === 0 ? <p className="text-[13px] text-muted">No invoices.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {invoices.map((i) => (
                <div key={i.id} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-mono font-medium">{i.number}</p>
                    <p className="text-[12px] text-muted">Due {fmtDate(i.dueDate)} · Paid {fmtMoney(i.paid, i.currency)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{fmtMoney(i.total, i.currency)}</span>
                    <Badge tone={statusTone(i.status)}>{i.status}</Badge>
                    <a href={`/api/invoices/${i.id}/pdf`} className="link text-[12px]">PDF</a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2>Messages with Your Migration Team</h2>
          <div className="max-h-48 overflow-y-auto space-y-2 rounded border border-border bg-bg p-2.5 text-[13px]">
            {messages.length === 0 ? <p className="text-muted">No messages yet.</p> : messages.map((m) => (
              <div key={m.id} className={`rounded p-2 ${m.senderId === currentUserId ? "bg-primary/10 ml-6" : "bg-surface mr-6 border border-border"}`}>
                <p>{m.body}</p>
                <p className="mt-0.5 text-[10px] text-muted">{fmtDateTime(m.createdAt)}</p>
              </div>
            ))}
          </div>
          <form action={sendMessageAction} className="flex gap-2">
            <input name="body" required placeholder="Write a message..." className="input flex-1" />
            <Button type="submit" size="sm">Send</Button>
          </form>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3">Appointments ({appointments.length})</h2>
          {appointments.length === 0 ? <p className="text-[13px] text-muted">No appointments scheduled.</p> : (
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

        <Card className="p-4">
          <h2 className="mb-3">Contact Details</h2>
          <form action={updateProfileAction} className="flex items-end gap-2">
            <Field label="Phone Number" className="flex-1"><input name="phone" defaultValue={client.phone || ""} className="input" /></Field>
            <Button type="submit" size="sm" variant="outline">Update</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
