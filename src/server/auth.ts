import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import type { Role, User } from "@prisma/client";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { DEFAULT_PERMISSIONS, DEFAULT_SCOPES, type Action, type Resource, type Scope } from "@/lib/permissions";
import { ForbiddenError } from "@/lib/errors";

export const SESSION_COOKIE = "mcrm_session";
export const DEVICE_COOKIE = "mcrm_device";
const sessionDays = () => Number(process.env.SESSION_DAYS || 7);

export async function clientInfo() {
  const h = await headers();
  return {
    ip: (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "local").trim(),
    userAgent: (h.get("user-agent") || "").slice(0, 300),
  };
}

const secureCookie = () => (process.env.APP_URL || "").startsWith("https://");

export async function createSession(userId: string, twoFactorPending: boolean) {
  const token = randomToken();
  const { ip, userAgent } = await clientInfo();
  const expiresAt = new Date(Date.now() + (twoFactorPending ? 10 * 60_000 : sessionDays() * 86400_000));
  await db.session.create({ data: { userId, tokenHash: sha256(token), ip, userAgent, expiresAt, twoFactorPending } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: secureCookie(), path: "/", expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) await db.session.deleteMany({ where: { tokenHash: sha256(t) } });
  jar.delete(SESSION_COOKIE);
}

export async function setTrustedDevice(userId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + 30 * 86400_000);
  const { userAgent } = await clientInfo();
  await db.trustedDevice.create({ data: { userId, tokenHash: sha256(token), expiresAt, label: userAgent.slice(0, 120) } });
  (await cookies()).set(DEVICE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookie(), path: "/", expires: expiresAt });
}
export async function isTrustedDevice(userId: string) {
  const t = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!t) return false;
  const d = await db.trustedDevice.findUnique({ where: { tokenHash: sha256(t) } });
  return !!d && d.userId === userId && d.expiresAt > new Date();
}

export type Ctx = {
  user: User;
  agencyId: string;
  role: Role;
  perms: Partial<Record<Resource, Action[]>>;
  scope: Scope;
  sessionId: string;
};

export const getSession = cache(async () => {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(t) }, include: { user: { include: { agency: true } } } });
  if (!s || s.expiresAt < new Date()) return null;
  if (s.user.status !== "ACTIVE" || s.user.agency?.suspendedAt) return null;
  if (Date.now() - s.lastSeenAt.getTime() > 15 * 60_000) {
    db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  return s;
});

const loadPermsCached = unstable_cache(
  async (agencyId: string, role: Role) => {
    const [overrides, scopeSetting] = await Promise.all([
      db.rolePermission.findMany({ where: { agencyId, role } }),
      db.setting.findUnique({ where: { agencyId_key: { agencyId, key: "roleScopes" } } }),
    ]);
    const perms = { ...DEFAULT_PERMISSIONS[role] };
    for (const o of overrides) perms[o.resource as Resource] = o.actions as Action[];
    const scopes = (scopeSetting?.value as Record<string, Scope> | null) || {};
    return { perms, scope: (scopes[role] || DEFAULT_SCOPES[role] || "agency") as Scope };
  },
  ["role-perms"],
  { revalidate: 60 },
);

async function loadPerms(agencyId: string, role: Role) {
  return loadPermsCached(agencyId, role);
}

export const getCtx = cache(async (): Promise<Ctx | null> => {
  const s = await getSession();
  if (!s || s.twoFactorPending || !s.user.agencyId) return null;
  const { perms, scope } = await loadPerms(s.user.agencyId, s.user.role);
  return { user: s.user, agencyId: s.user.agencyId, role: s.user.role, perms, scope, sessionId: s.id };
});

/** Staff-only pages/actions. */
export async function requireStaff(resource?: Resource, action: Action = "view"): Promise<Ctx> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.twoFactorPending) redirect("/login/2fa");
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  if (ctx.role === "CLIENT") redirect("/portal");
  if (resource && !can(ctx, resource, action)) throw new ForbiddenError();
  return ctx;
}

export async function requireClient(): Promise<Ctx & { clientId: string }> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.twoFactorPending) redirect("/login/2fa");
  const ctx = await getCtx();
  if (!ctx || ctx.role !== "CLIENT" || !ctx.user.clientId) redirect("/login");
  return { ...ctx, clientId: ctx.user.clientId };
}

export function can(ctx: Pick<Ctx, "perms">, resource: Resource, action: Action = "view") {
  return !!ctx.perms[resource]?.includes(action);
}
export function assertCan(ctx: Ctx, resource: Resource, action: Action = "view") {
  if (!can(ctx, resource, action)) throw new ForbiddenError();
}

/** Prisma where-fragment restricting records by role scope. */
export function scopeWhere(ctx: Ctx, kind: "client" | "lead" | "case"): Record<string, unknown> {
  const base = { agencyId: ctx.agencyId };
  if (ctx.scope === "agency") return base;
  if (ctx.scope === "branch") return { ...base, branchId: ctx.user.branchId ?? "__none__" };
  // assigned
  if (ctx.role === "REFERRAL_PARTNER") {
    return kind === "case" ? { ...base, id: "__none__" } : { ...base, referralPartnerId: ctx.user.partnerId ?? "__none__" };
  }
  if (kind === "lead") return { ...base, assignedToId: ctx.user.id };
  if (kind === "client") return { ...base, assignedAgentId: ctx.user.id };
  return { ...base, OR: [{ agentId: ctx.user.id }, { caseOfficerId: ctx.user.id }] };
}
