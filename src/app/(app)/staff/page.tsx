import { statusTone } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { hashPassword, randomToken, sha256 } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { ROLE_LABELS, STAFF_ROLES } from "@/lib/permissions";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import type { Role } from "@prisma/client";

export default async function StaffPage() {
  const ctx = await requireStaff("staff");
  const [users, branches] = await Promise.all([
    db.user.findMany({ where: { agencyId: ctx.agencyId, NOT: { role: "CLIENT" } }, include: { branch: true }, orderBy: { name: "asc" } }),
    db.branch.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, orderBy: { name: "asc" } }),
  ]);

  async function addStaff(fd: FormData) {
    "use server";
    const c = await requireStaff("staff", "create");
    const email = String(fd.get("email") || "").trim().toLowerCase();
    const name = String(fd.get("name") || "").trim();
    const role = String(fd.get("role") || "CASE_OFFICER") as Role;
    const branchId = String(fd.get("branchId") || "") || null;
    const marn = String(fd.get("marn") || "").trim() || null;
    const password = String(fd.get("password") || "");
    if (!email || !name) return;

    const passwordHash = password.length >= 12 ? await hashPassword(password) : null;
    const u = await db.user.create({
      data: {
        agencyId: c.agencyId, email, name, role, branchId, marn,
        status: passwordHash ? "ACTIVE" : "INVITED",
        passwordHash,
        emailVerifiedAt: passwordHash ? new Date() : null,
      },
    });
    if (!passwordHash) {
      const token = randomToken();
      await db.authToken.create({ data: { type: "INVITE", tokenHash: sha256(token), userId: u.id, expiresAt: new Date(Date.now() + 7 * 86400_000) } });
    }
    await audit(c, "CREATE_STAFF", "User", u.id, `Added staff ${email} (${role})`);
    revalidatePath("/staff");
  }

  async function toggleStatus(fd: FormData) {
    "use server";
    const c = await requireStaff("staff", "edit");
    const id = String(fd.get("id"));
    if (id === c.user.id) return;
    const next = String(fd.get("next")) as "ACTIVE" | "SUSPENDED";
    await db.user.updateMany({ where: { id, agencyId: c.agencyId }, data: { status: next } });
    if (next === "SUSPENDED") await db.session.deleteMany({ where: { userId: id } });
    await audit(c, next === "SUSPENDED" ? "SUSPEND_USER" : "REACTIVATE_USER", "User", id);
    revalidatePath("/staff");
  }

  async function addBranch(fd: FormData) {
    "use server";
    const c = await requireStaff("staff", "create");
    const name = String(fd.get("name") || "").trim();
    if (!name) return;
    await db.branch.create({ data: { agencyId: c.agencyId, name, address: String(fd.get("address") || "") || null } });
    revalidatePath("/staff");
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Staff & Branches" subtitle="Manage migration agents, case officers, branch assignments, and access" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Card className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead className="border-b border-border bg-surface-2/60">
                <tr><th className="th">Name</th><th className="th">Role</th><th className="th">Branch</th><th className="th">MARN</th><th className="th">Status</th><th className="th text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="td"><p className="font-medium">{u.name}</p><p className="text-[12px] text-muted">{u.email}</p></td>
                    <td className="td">{ROLE_LABELS[u.role]}</td>
                    <td className="td text-muted">{u.branch?.name || "—"}</td>
                    <td className="td font-mono">{u.marn || "—"}</td>
                    <td className="td"><Badge tone={statusTone(u.status)}>{u.status}</Badge></td>
                    <td className="td text-right">
                      {can(ctx, "staff", "edit") && u.id !== ctx.user.id && (
                        <form action={toggleStatus}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="next" value={u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
                          <button type="submit" className="rounded border border-border px-2 py-1 text-[11px] hover:bg-surface-2">
                            {u.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="p-4">
            <h2 className="mb-3">Branches ({branches.length})</h2>
            <div className="divide-y divide-border text-[13px]">
              {branches.map((b) => (
                <div key={b.id} className="flex justify-between py-2"><span className="font-medium">{b.name}</span><span className="text-muted">{b.address || b.timezone}</span></div>
              ))}
            </div>
          </Card>
        </div>

        {can(ctx, "staff", "create") && (
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="mb-3">Add Staff Member</h2>
              <form action={addStaff} className="space-y-3">
                <Field label="Full Name" required><input name="name" required className="input" /></Field>
                <Field label="Email" required><input name="email" type="email" required className="input" /></Field>
                <Field label="Role"><select name="role" className="input">{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></Field>
                <Field label="Branch"><select name="branchId" className="input">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
                <Field label="MARN (if Migration Agent)"><input name="marn" className="input font-mono" /></Field>
                <Field label="Initial Password (min 12 chars)" hint="Leave blank to create an invited account."><input name="password" type="password" minLength={12} className="input" /></Field>
                <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Create Staff Account</button>
              </form>
            </Card>
            <Card className="p-4">
              <h2 className="mb-3">Add Branch</h2>
              <form action={addBranch} className="space-y-3">
                <Field label="Branch Name" required><input name="name" required className="input" /></Field>
                <Field label="Address"><input name="address" className="input" /></Field>
                <button type="submit" className="h-9 w-full rounded-md border border-border bg-surface-2 text-[13px] font-medium">Add Branch</button>
              </form>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
