import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { db } from "@/lib/db";
import { syncNewsSources } from "@/server/news-sync";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let remindersCreated = 0;
  let jobsProcessed = 0;

  // 1. Deadline reminders
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const deadlines = await db.deadline.findMany({ where: { completedAt: null } });

  for (const d of deadlines) {
    const diffDays = Math.round((d.dueDate.getTime() - todayUtc.getTime()) / 86400_000);
    const matched = d.intervals.find((i) => i === diffDays) ?? (diffDays < 0 ? -1 : null);
    if (matched === null) continue;
    const dedupeKey = `deadline:${d.id}:${matched}:${matched < 0 ? todayUtc.toISOString().slice(0, 10) : "exact"}`;
    const exists = await db.reminderLog.findUnique({ where: { dedupeKey } });
    if (exists) continue;
    await db.$transaction(async (tx) => {
      await tx.reminderLog.create({ data: { agencyId: d.agencyId, dedupeKey, deadlineId: d.id } });
      if (d.ownerId) {
        const msg = diffDays < 0 ? `Overdue by ${Math.abs(diffDays)} day(s)` : diffDays === 0 ? "Due today" : `Due in ${diffDays} day(s)`;
        await tx.notification.create({
          data: {
            agencyId: d.agencyId,
            userId: d.ownerId,
            title: `Deadline Reminder: ${d.title}`,
            body: `${msg} (${d.dueDate.toISOString().slice(0, 10)})`,
            link: d.caseId ? `/cases/${d.caseId}` : "/tasks",
            kind: diffDays <= 3 ? "URGENT" : "REMINDER",
          },
        });
      }
    });
    remindersCreated++;
  }

  // 2. Drain pending jobs (up to 20 per invocation)
  const jobs = await db.job.findMany({ where: { status: "PENDING", runAt: { lte: now } }, orderBy: { runAt: "asc" }, take: 20 });
  for (const job of jobs) {
    try {
      const payload = (job.payload || {}) as Record<string, string>;
      if (job.type === "email.send" && payload.emailId) {
        const email = await db.emailOutbox.findUnique({ where: { id: payload.emailId } });
        if (email && email.status === "QUEUED") {
          if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) {
            await db.emailOutbox.update({ where: { id: email.id }, data: { status: "FAILED", error: "SMTP not configured", attempts: { increment: 1 } } });
          } else {
            const transporter = nodemailer.createTransport({
              host: process.env.SMTP_HOST,
              port: Number(process.env.SMTP_PORT || 587),
              secure: process.env.SMTP_SECURE === "true",
              auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
            });
            const info = await transporter.sendMail({ from: process.env.SMTP_FROM, to: email.to, subject: email.subject, text: email.body });
            await db.emailOutbox.update({ where: { id: email.id }, data: { status: "SENT", sentAt: new Date(), messageId: info.messageId, attempts: { increment: 1 }, error: null } });
          }
        }
      } else if (job.type === "news.sync" && job.agencyId) {
        await syncNewsSources(job.agencyId);
      }
      await db.job.update({ where: { id: job.id }, data: { status: "COMPLETED", completedAt: new Date() } });
      jobsProcessed++;
    } catch (e) {
      await db.job.update({
        where: { id: job.id },
        data: { status: job.attempts + 1 >= job.maxAttempts ? "DEAD" : "PENDING", attempts: { increment: 1 }, lastError: (e as Error).message.slice(0, 300) },
      });
    }
  }

  return NextResponse.json({ ok: true, remindersCreated, jobsProcessed });
}
