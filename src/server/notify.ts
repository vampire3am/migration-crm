import "server-only";
import { db, type Tx } from "@/lib/db";

export const smtpConfigured = () => !!(process.env.SMTP_HOST && process.env.SMTP_FROM);

/** Queue an email in the outbox; the worker delivers it via configured SMTP (or marks FAILED honestly). */
export async function queueEmail(
  agencyId: string,
  to: string,
  subject: string,
  body: string,
  opts: { clientId?: string; leadId?: string; createdById?: string; draft?: boolean } = {},
  tx: Tx = db,
) {
  const e = await tx.emailOutbox.create({
    data: {
      agencyId, to, subject, body, clientId: opts.clientId, leadId: opts.leadId, createdById: opts.createdById,
      status: opts.draft ? "DRAFT" : "QUEUED",
    },
  });
  if (!opts.draft) await tx.job.create({ data: { agencyId, type: "email.send", payload: { emailId: e.id } } });
  return e;
}

export async function notify(
  userIds: (string | null | undefined)[],
  agencyId: string | null,
  title: string,
  body?: string,
  link?: string,
  kind = "INFO",
  tx: Tx = db,
) {
  const ids = [...new Set(userIds.filter(Boolean) as string[])];
  if (!ids.length) return;
  await tx.notification.createMany({ data: ids.map((userId) => ({ userId, agencyId, title, body, link, kind })) });
}
