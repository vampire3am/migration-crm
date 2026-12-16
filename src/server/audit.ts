import "server-only";
import type { Prisma } from "@prisma/client";
import { db, type Tx } from "@/lib/db";
import type { Ctx } from "./auth";

const SENSITIVE = /password|secret|token|totp|hash|signature/i;

export function diff(before: Record<string, unknown> | null, after: Record<string, unknown>) {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of Object.keys(after)) {
    if (["updatedAt", "version"].includes(k)) continue;
    const a = before?.[k], b = after[k];
    if (JSON.stringify(a) !== JSON.stringify(b)) out[k] = SENSITIVE.test(k) ? { from: "•••", to: "•••" } : { from: a ?? null, to: b ?? null };
  }
  return out;
}

export async function audit(
  ctx: Pick<Ctx, "agencyId"> & { user: { id: string } } | null,
  action: string,
  entityType: string,
  entityId: string | null,
  summary?: string,
  changes?: unknown,
  tx: Tx = db,
) {
  await tx.auditLog.create({
    data: {
      agencyId: ctx?.agencyId ?? null,
      userId: ctx?.user.id ?? null,
      action,
      entityType,
      entityId,
      summary: summary?.slice(0, 500),
      changes: (changes ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function activity(
  ctx: Ctx,
  entityType: string,
  entityId: string,
  kind: string,
  subject: string,
  body?: string | null,
  tx: Tx = db,
  internal = true,
) {
  await tx.activity.create({
    data: { agencyId: ctx.agencyId, entityType, entityId, kind, subject, body: body ?? null, createdById: ctx.user.id, internal },
  });
}

/** Gap-free sequential numbering per agency (row lock via upsert + update in the same tx). */
export async function nextNumber(tx: Tx, agencyId: string, name: string, prefix: string, pad = 5) {
  const rows = await tx.$queryRaw<{ next: number }[]>`
    INSERT INTO "NumberSequence" ("agencyId","name","next") VALUES (${agencyId}, ${name}, 2)
    ON CONFLICT ("agencyId","name") DO UPDATE SET "next" = "NumberSequence"."next" + 1
    RETURNING "next"`;
  const n = rows[0].next - 1;
  return `${prefix}${String(n).padStart(pad, "0")}`;
}
