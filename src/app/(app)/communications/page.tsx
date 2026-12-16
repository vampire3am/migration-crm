import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { queueEmail, smtpConfigured } from "@/server/notify";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { fmtDateTime, statusTone } from "@/lib/utils";

export default async function CommunicationsPage() {
  const ctx = await requireStaff("communications");
  const [outbox, templates, clients, messages] = await Promise.all([
    db.emailOutbox.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.emailTemplate.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { name: "asc" } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, email: true, phone: true }, take: 150 }),
    db.message.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  const hasSmtp = smtpConfigured();

  async function sendOrDraftEmail(fd: FormData) {
    "use server";
    const c = await requireStaff("communications", "create");
    const to = String(fd.get("to") || "").trim();
    const subject = String(fd.get("subject") || "").trim();
    const body = String(fd.get("body") || "").trim();
    const draft = fd.get("mode") === "draft" || !smtpConfigured();
    if (!to || !subject || !body) return;
    await queueEmail(c.agencyId, to, subject, body, { createdById: c.user.id, draft });
    revalidatePath("/communications");
  }

  async function sendPortalMessage(fd: FormData) {
    "use server";
    const c = await requireStaff("communications", "create");
    const clientId = String(fd.get("clientId") || "");
    const body = String(fd.get("body") || "").trim();
    if (!clientId || !body) return;
    await db.message.create({ data: { agencyId: c.agencyId, clientId, threadKey: `CLIENT:${clientId}`, senderId: c.user.id, body } });
    revalidatePath("/communications");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Communications"
        subtitle={hasSmtp ? "SMTP configured — emails can be queued or drafted." : "SMTP not configured — emails save as drafts; use mailto: or WhatsApp click-to-chat links."}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3">Compose Email</h2>
          <form action={sendOrDraftEmail} className="space-y-3">
            <Field label="To" required><input name="to" type="email" required className="input" /></Field>
            <Field label="Subject" required><input name="subject" required className="input" /></Field>
            <Field label="Message" required><textarea name="body" required rows={4} className="input" /></Field>
            <div className="flex gap-2">
              <button type="submit" name="mode" value="draft" className="h-9 rounded-md border border-border px-3 text-[13px] font-medium hover:bg-surface-2">Save Draft</button>
              {hasSmtp && <button type="submit" name="mode" value="send" className="h-9 rounded-md bg-primary px-3 text-[13px] font-medium text-white">Queue Send</button>}
            </div>
          </form>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3">Client Portal Message</h2>
          <form action={sendPortalMessage} className="space-y-3">
            <Field label="Client" required>
              <select name="clientId" required className="input">
                <option value="">Select client...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
              </select>
            </Field>
            <Field label="Message" required><textarea name="body" required rows={4} className="input" /></Field>
            <button type="submit" className="h-9 rounded-md bg-primary px-3 text-[13px] font-medium text-white">Send to Portal</button>
          </form>
          {messages.length > 0 && (
            <div className="mt-4 border-t border-border pt-3 space-y-2 max-h-40 overflow-y-auto text-[12px]">
              {messages.slice(0, 5).map((m) => (
                <div key={m.id} className="rounded bg-surface-2 p-2">
                  <p>{m.body}</p>
                  <p className="text-[11px] text-muted mt-0.5">{fmtDateTime(m.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3">Email Outbox ({outbox.length})</h2>
          {outbox.length === 0 ? <p className="text-[13px] text-muted">No emails drafted or queued.</p> : (
            <div className="divide-y divide-border text-[13px]">
              {outbox.map((e) => (
                <div key={e.id} className="flex items-center justify-between py-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{e.subject}</p>
                    <p className="truncate text-[12px] text-muted">To: {e.to}</p>
                    {e.error && <p className="text-[11px] text-danger">{e.error}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={`mailto:${encodeURIComponent(e.to)}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`} className="text-[11px] link">mailto:</a>
                    <Badge tone={statusTone(e.status)}>{e.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-3">Templates ({templates.length})</h2>
          <div className="divide-y divide-border text-[13px]">
            {templates.map((t) => (
              <div key={t.id} className="py-2">
                <div className="flex items-center justify-between"><span className="font-medium">{t.name}</span><Badge>{t.kind}</Badge></div>
                <p className="mt-0.5 text-[12px] text-muted line-clamp-2">{t.body}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
