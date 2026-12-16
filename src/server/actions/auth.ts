"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { decrypt, encrypt, hashPassword, passwordProblems, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { type ActionResult, AppError, safe, toResult } from "@/lib/errors";
import {
  clientInfo, createSession, destroySession, getSession, isTrustedDevice, setTrustedDevice,
} from "@/server/auth";
import { audit } from "@/server/audit";
import { bootstrapAgency } from "@/server/bootstrap";
import { notify, queueEmail } from "@/server/notify";

const WINDOW_MS = 15 * 60_000;

async function rateLimited(email: string, ip: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const [byEmail, byIp] = await Promise.all([
    db.loginEvent.count({ where: { email, success: false, createdAt: { gte: since } } }),
    db.loginEvent.count({ where: { ip, success: false, createdAt: { gte: since } } }),
  ]);
  return byEmail >= 5 || byIp >= 20;
}

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export async function loginAction(_: unknown, fd: FormData): Promise<ActionResult> {
  let dest = "/dashboard";
  try {
    const { email, password } = loginSchema.parse(Object.fromEntries(fd));
    const { ip, userAgent } = await clientInfo();
    if (await rateLimited(email, ip)) {
      await db.loginEvent.create({ data: { email, success: false, reason: "RATE_LIMITED", ip, userAgent } });
      throw new AppError("Too many attempts. Please wait 15 minutes and try again.", 429);
    }
    const user = await db.user.findUnique({ where: { email }, include: { agency: true } });
    const ok = await verifyPassword(password, user?.passwordHash);
    const fail = async (reason: string) => {
      await db.loginEvent.create({ data: { email, userId: user?.id, success: false, reason, ip, userAgent } });
      throw new AppError("Invalid email or password.", 401);
    };
    if (!user || !ok) {
      if (user) {
        const failed = user.failedLogins + 1;
        await db.user.update({
          where: { id: user.id },
          data: { failedLogins: failed, lockedUntil: failed >= 10 ? new Date(Date.now() + 30 * 60_000) : undefined },
        });
      }
      return await fail("BAD_CREDENTIALS");
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) throw new AppError("Account temporarily locked. Try again later or contact your administrator.", 423);
    if (user.status !== "ACTIVE") return await fail("INACTIVE");
    if (user.agency?.suspendedAt) return await fail("AGENCY_SUSPENDED");

    const seenIp = await db.loginEvent.findFirst({ where: { userId: user.id, success: true, ip } });
    const anyPrior = await db.loginEvent.findFirst({ where: { userId: user.id, success: true } });
    const suspicious = !!anyPrior && !seenIp;
    await db.loginEvent.create({ data: { email, userId: user.id, success: true, ip, userAgent, suspicious } });
    await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
    if (suspicious) {
      await notify([user.id], user.agencyId, "New sign-in location", `A sign-in from a new network (${ip}) was recorded. If this was not you, change your password and revoke sessions.`, "/settings/security", "SECURITY");
    }
    const needs2fa = !!user.totpEnabledAt && !(await isTrustedDevice(user.id));
    await createSession(user.id, needs2fa);
    dest = needs2fa ? "/login/2fa" : user.role === "CLIENT" ? "/portal" : "/dashboard";
  } catch (e) {
    return toResult(e);
  }
  redirect(dest);
}

export async function verify2faAction(_: unknown, fd: FormData): Promise<ActionResult> {
  let dest = "/dashboard";
  try {
    const s = await getSession();
    if (!s || !s.twoFactorPending) throw new AppError("Your sign-in session expired. Please sign in again.", 401);
    const code = String(fd.get("code") || "").replace(/\s/g, "");
    const { ip, userAgent } = await clientInfo();
    if (await rateLimited(s.user.email, ip)) throw new AppError("Too many attempts. Please wait 15 minutes.", 429);
    let valid = false;
    if (/^\d{6}$/.test(code) && s.user.totpSecret) {
      valid = totp(decrypt(s.user.totpSecret), s.user.email).validate({ token: code, window: 1 }) !== null;
    } else if (code.length >= 8) {
      const rc = await db.recoveryCode.findFirst({ where: { userId: s.user.id, codeHash: sha256(code.toUpperCase()), usedAt: null } });
      if (rc) {
        await db.recoveryCode.update({ where: { id: rc.id }, data: { usedAt: new Date() } });
        valid = true;
        await audit({ agencyId: s.user.agencyId!, user: s.user }, "RECOVERY_CODE_USED", "User", s.user.id);
      }
    }
    if (!valid) {
      await db.loginEvent.create({ data: { email: s.user.email, userId: s.user.id, success: false, reason: "BAD_2FA", ip, userAgent } });
      throw new AppError("Invalid verification code.", 401);
    }
    await db.session.delete({ where: { id: s.id } });
    await createSession(s.user.id, false);
    if (fd.get("remember") === "on") await setTrustedDevice(s.user.id);
    dest = s.user.role === "CLIENT" ? "/portal" : "/dashboard";
  } catch (e) {
    return toResult(e);
  }
  redirect(dest);
}

export async function logoutAction() {
  const s = await getSession();
  if (s) await audit(s.user.agencyId ? { agencyId: s.user.agencyId, user: s.user } : null, "LOGOUT", "User", s.user.id);
  await destroySession();
  redirect("/login");
}

function totp(secret: string, label: string) {
  return new OTPAuth.TOTP({ issuer: "Migration CRM", label, algorithm: "SHA1", digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) });
}

// ── First-run setup ──
const setupSchema = z.object({
  agencyName: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().max(200),
  timezone: z.string().min(3),
  setupToken: z.string().optional(),
});

export async function setupAction(_: unknown, fd: FormData): Promise<ActionResult> {
  try {
    const d = setupSchema.parse(Object.fromEntries(fd));
    const expected = process.env.SETUP_TOKEN;
    if (expected && d.setupToken !== expected) throw new AppError("Invalid setup token. See the console output of setup.ps1.", 403);
    const pwErr = passwordProblems(d.password);
    if (pwErr) throw new AppError(pwErr, 400, { password: pwErr });
    const passwordHash = await hashPassword(d.password);
    await db.$transaction(async (tx) => {
      // Serialise concurrent setups and refuse if any user already exists.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(4242)`;
      if ((await tx.user.count()) > 0) throw new AppError("Setup has already been completed.", 409);
      const slug = d.agencyName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agency";
      const agency = await tx.agency.create({ data: { name: d.agencyName, slug, timezone: d.timezone } });
      const user = await tx.user.create({
        data: { agencyId: agency.id, email: d.email, name: d.name, role: "AGENCY_ADMIN", passwordHash, emailVerifiedAt: new Date(), timezone: d.timezone },
      });
      await bootstrapAgency(tx, agency.id, user.id);
      await audit({ agencyId: agency.id, user }, "SETUP", "Agency", agency.id, "First administrator and agency created", undefined, tx);
    }, { timeout: 30000 });
  } catch (e) {
    return toResult(e);
  }
  redirect("/login?setup=1");
}

// ── Password reset ──
export async function requestResetAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const email = z.string().trim().toLowerCase().email().parse(fd.get("email"));
    const { ip, userAgent } = await clientInfo();
    if (await rateLimited(email, ip)) throw new AppError("Too many requests. Please wait 15 minutes.", 429);
    await db.loginEvent.create({ data: { email, success: false, reason: "RESET_REQUEST", ip, userAgent } });
    const user = await db.user.findUnique({ where: { email } });
    if (user?.agencyId && user.status === "ACTIVE") {
      const token = randomToken();
      await db.authToken.create({ data: { type: "PASSWORD_RESET", tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 3600_000) } });
      const url = `${process.env.APP_URL}/reset-password?token=${token}`;
      await queueEmail(user.agencyId, user.email, "Reset your password", `A password reset was requested for your account.\n\nReset link (valid 1 hour): ${url}\n\nIf you did not request this, ignore this email.`);
    }
    return "If an account exists for that email and email delivery is configured, a reset link has been sent. Otherwise ask your administrator for a reset link.";
  });
}

export async function resetPasswordAction(_: unknown, fd: FormData): Promise<ActionResult> {
  try {
    const token = String(fd.get("token") || "");
    const password = String(fd.get("password") || "");
    const pwErr = passwordProblems(password);
    if (pwErr) throw new AppError(pwErr, 400, { password: pwErr });
    if (password !== fd.get("confirm")) throw new AppError("Passwords do not match.", 400, { confirm: "Passwords do not match." });
    const t = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!t || t.usedAt || t.expiresAt < new Date() || !["PASSWORD_RESET", "INVITE"].includes(t.type)) throw new AppError("This link is invalid or has expired.");
    const passwordHash = await hashPassword(password);
    await db.$transaction(async (tx) => {
      await tx.authToken.update({ where: { id: t.id }, data: { usedAt: new Date() } });
      const u = await tx.user.update({
        where: { id: t.userId },
        data: { passwordHash, status: "ACTIVE", failedLogins: 0, lockedUntil: null, emailVerifiedAt: new Date() },
      });
      await tx.session.deleteMany({ where: { userId: t.userId } });
      await audit(u.agencyId ? { agencyId: u.agencyId, user: u } : null, t.type === "INVITE" ? "INVITE_ACCEPTED" : "PASSWORD_RESET", "User", u.id, undefined, undefined, tx);
    });
  } catch (e) {
    return toResult(e);
  }
  redirect("/login?reset=1");
}

// ── 2FA enrolment (signed-in user) ──
export async function begin2faAction(): Promise<ActionResult<{ secret: string; qr: string }>> {
  return safe(async () => {
    const s = await getSession();
    if (!s || s.twoFactorPending) throw new AppError("Not signed in", 401);
    const secret = new OTPAuth.Secret({ size: 20 }).base32;
    await db.user.update({ where: { id: s.user.id }, data: { totpSecret: encrypt(secret), totpEnabledAt: null } });
    const qr = await QRCode.toDataURL(totp(secret, s.user.email).toString());
    return { secret, qr };
  });
}

export async function confirm2faAction(_: unknown, fd: FormData): Promise<ActionResult<{ codes: string[] }>> {
  return safe(async () => {
    const s = await getSession();
    if (!s || !s.user.totpSecret) throw new AppError("Start enrolment first.");
    const code = String(fd.get("code") || "").trim();
    if (totp(decrypt(s.user.totpSecret), s.user.email).validate({ token: code, window: 1 }) === null) throw new AppError("Invalid code. Check your authenticator app time.");
    const codes = Array.from({ length: 10 }, () => randomToken(6).replace(/[-_]/g, "X").slice(0, 10).toUpperCase());
    await db.$transaction([
      db.recoveryCode.deleteMany({ where: { userId: s.user.id } }),
      db.recoveryCode.createMany({ data: codes.map((c) => ({ userId: s.user.id, codeHash: sha256(c) })) }),
      db.user.update({ where: { id: s.user.id }, data: { totpEnabledAt: new Date() } }),
    ]);
    await audit({ agencyId: s.user.agencyId!, user: s.user }, "2FA_ENABLED", "User", s.user.id);
    return { codes };
  });
}

export async function disable2faAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const s = await getSession();
    if (!s) throw new AppError("Not signed in", 401);
    if (!(await verifyPassword(String(fd.get("password") || ""), s.user.passwordHash))) throw new AppError("Incorrect password.");
    await db.$transaction([
      db.recoveryCode.deleteMany({ where: { userId: s.user.id } }),
      db.trustedDevice.deleteMany({ where: { userId: s.user.id } }),
      db.user.update({ where: { id: s.user.id }, data: { totpEnabledAt: null, totpSecret: null } }),
    ]);
    await audit({ agencyId: s.user.agencyId!, user: s.user }, "2FA_DISABLED", "User", s.user.id);
    return "Two-factor authentication disabled.";
  });
}

export async function changePasswordAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaffOrClient();
    if (!(await verifyPassword(String(fd.get("current") || ""), ctx.passwordHash))) throw new AppError("Current password is incorrect.", 400, { current: "Incorrect" });
    const pw = String(fd.get("password") || "");
    const err = passwordProblems(pw);
    if (err) throw new AppError(err, 400, { password: err });
    await db.user.update({ where: { id: ctx.id }, data: { passwordHash: await hashPassword(pw) } });
    const s = await getSession();
    await db.session.deleteMany({ where: { userId: ctx.id, NOT: { id: s!.id } } });
    await audit({ agencyId: ctx.agencyId!, user: ctx }, "PASSWORD_CHANGED", "User", ctx.id);
    return "Password changed. Other sessions were signed out.";
  });
}

export async function revokeSessionAction(id: string): Promise<ActionResult> {
  return safe(async () => {
    const u = await requireStaffOrClient();
    await db.session.deleteMany({ where: { id, userId: u.id } });
    return "Session revoked.";
  });
}

async function requireStaffOrClient() {
  const s = await getSession();
  if (!s || s.twoFactorPending) throw new AppError("Not signed in", 401);
  return s.user;
}

