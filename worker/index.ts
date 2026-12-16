import fs from "node:fs";
import nodemailer from "nodemailer";
import { db } from "../src/lib/db";
import { syncNewsSources } from "../src/server/news-sync";

if (fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

const WORKER_ID = `worker-${process.pid}`;
const POLL_MS = 5000;

async function recoverStaleJobs() {
  // Recover jobs that were locked > 5 minutes ago (e.g. after crash/restart)
  const staleBefore = new Date(Date.now() - 5 * 60_000);
  const res = await db.job.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: staleBefore } },
    data: { status: "PENDING", lockedAt: null, lockedBy: null },
  });
  if (res.count > 0) console.log(`[worker] Recovered ${res.count} stale job(s).`);
}

async function processDeadlines() {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const deadlines = await db.deadline.findMany({ where: { completedAt: null } });

  for (const d of deadlines) {
    const diffDays = Math.round((d.dueDate.getTime() - todayUtc.getTime()) / 86400_000);
    const matchedInterval = d.intervals.find((i) => i === diffDays) ?? (diffDays < 0 ? -1 : null);
    if (matchedInterval === null) continue;

    const dateKey = todayUtc.toISOString().slice(0, 10);
    const dedupeKey = `deadline:${d.id}:${matchedInterval}:${matchedInterval < 0 ? dateKey : "exact"}`;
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
  }
}

async function processEmailJob(emailId: string) {
  const email = await db.emailOutbox.findUnique({ where: { id: emailId } });
  if (!email || email.status === "SENT" || email.status === "CANCELLED") return;

  if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) {
    await db.emailOutbox.update({
      where: { id: email.id },
      data: { status: "FAILED", error: "SMTP is not configured in .env", attempts: { increment: 1 } },
    });
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: email.to,
      subject: email.subject,
      text: email.body,
    });
    await db.emailOutbox.update({
      where: { id: email.id },
      data: { status: "SENT", sentAt: new Date(), messageId: info.messageId, attempts: { increment: 1 }, error: null },
    });
  } catch (e) {
    await db.emailOutbox.update({
      where: { id: email.id },
      data: { status: "FAILED", error: (e as Error).message.slice(0, 300), attempts: { increment: 1 } },
    });
    throw e;
  }
}

async function claimAndRunNextJob() {
  const job = await db.job.findFirst({
    where: { status: "PENDING", runAt: { lte: new Date() } },
    orderBy: { runAt: "asc" },
  });
  if (!job) return false;

  const claimed = await db.job.updateMany({
    where: { id: job.id, status: "PENDING" },
    data: { status: "RUNNING", lockedAt: new Date(), lockedBy: WORKER_ID },
  });
  if (claimed.count === 0) return false;

  try {
    const payload = (job.payload || {}) as Record<string, string>;
    if (job.type === "email.send" && payload.emailId) {
      await processEmailJob(payload.emailId);
    } else if (job.type === "news.sync" && job.agencyId) {
      await syncNewsSources(job.agencyId);
    }
    await db.job.update({
      where: { id: job.id },
      data: { status: "COMPLETED", completedAt: new Date(), lockedAt: null, lockedBy: null },
    });
  } catch (e) {
    const attempts = job.attempts + 1;
    const dead = attempts >= job.maxAttempts;
    await db.job.update({
      where: { id: job.id },
      data: {
        status: dead ? "DEAD" : "PENDING",
        attempts,
        runAt: new Date(Date.now() + attempts * 60_000),
        lastError: (e as Error).message.slice(0, 400),
        lockedAt: null,
        lockedBy: null,
      },
    });
  }
  return true;
}

async function main() {
  console.log(`[worker] Started (${WORKER_ID})`);
  await recoverStaleJobs();

  let lastDeadlineCheck = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      while (await claimAndRunNextJob()) {
        // drain queue
      }
      if (Date.now() - lastDeadlineCheck > 60_000) {
        await processDeadlines();
        lastDeadlineCheck = Date.now();
      }
    } catch (e) {
      console.error("[worker] Loop error:", (e as Error).message);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
