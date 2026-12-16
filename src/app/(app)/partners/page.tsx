import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Card, EmptyState, Field, PageHeader } from "@/components/ui";

export default async function PartnersPage() {
  const ctx = await requireStaff("partners");
  const partners = await db.referralPartner.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, orderBy: { name: "asc" } });

  async function createPartner(fd: FormData) {
    "use server";
    const c = await requireStaff("partners", "create");
    const name = String(fd.get("name") || "").trim();
    if (!name) return;
    await db.referralPartner.create({
      data: {
        agencyId: c.agencyId, name,
        company: String(fd.get("company") || "") || null,
        email: String(fd.get("email") || "") || null,
        phone: String(fd.get("phone") || "") || null,
        commissionRate: fd.get("commissionRate") ? Number(fd.get("commissionRate")) : null,
      },
    });
    revalidatePath("/partners");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Referral Partners" subtitle="Education agents, B2B partners, and referral sources" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {partners.length === 0 ? <EmptyState title="No referral partners" body="Add a referral partner to track referred leads and commissions." /> : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Partner</th><th className="th">Company</th><th className="th">Contact</th><th className="th">Commission %</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {partners.map((p) => (
                    <tr key={p.id}>
                      <td className="td font-medium">{p.name}</td>
                      <td className="td text-muted">{p.company || "—"}</td>
                      <td className="td">{p.email || "—"} {p.phone ? `· ${p.phone}` : ""}</td>
                      <td className="td">{p.commissionRate ? `${p.commissionRate}%` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "partners", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Add Partner</h2>
            <form action={createPartner} className="space-y-3">
              <Field label="Name" required><input name="name" required className="input" /></Field>
              <Field label="Company"><input name="company" className="input" /></Field>
              <Field label="Email"><input name="email" type="email" className="input" /></Field>
              <Field label="Phone"><input name="phone" className="input" /></Field>
              <Field label="Commission %"><input name="commissionRate" type="number" step="0.5" className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white hover:bg-primary-hover">Add Partner</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
