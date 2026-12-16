import { revalidatePath } from "next/cache";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Card, EmptyState, Field, PageHeader } from "@/components/ui";

export default async function EmployersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireStaff("employers");
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const employers = await db.employer.findMany({
    where: {
      agencyId: ctx.agencyId, archivedAt: null,
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { abn: { contains: q, mode: "insensitive" } }] } : {}),
    },
    include: { _count: { select: { sponsorships: true } } },
    orderBy: { name: "asc" },
  });

  async function createEmployer(fd: FormData) {
    "use server";
    const c = await requireStaff("employers", "create");
    const name = String(fd.get("name") || "").trim();
    if (!name) return;
    await db.employer.create({
      data: {
        agencyId: c.agencyId, name,
        abn: String(fd.get("abn") || "") || null,
        industry: String(fd.get("industry") || "") || null,
        state: String(fd.get("state") || "") || null,
        contactName: String(fd.get("contactName") || "") || null,
        contactEmail: String(fd.get("contactEmail") || "") || null,
        contactPhone: String(fd.get("contactPhone") || "") || null,
      },
    });
    revalidatePath("/employers");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Employers" subtitle="Sponsoring businesses and employer contacts" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {employers.length === 0 ? (
            <EmptyState title="No employers yet" body="Add a sponsoring employer to manage SBS, nominations, and linked employees." />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Business</th><th className="th">ABN</th><th className="th">Contact</th><th className="th">Sponsorships</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {employers.map((e) => (
                    <tr key={e.id}>
                      <td className="td"><p className="font-medium">{e.name}</p><p className="text-[12px] text-muted">{e.industry || "—"} {e.state ? `· ${e.state}` : ""}</p></td>
                      <td className="td font-mono">{e.abn || "—"}</td>
                      <td className="td"><p>{e.contactName || "—"}</p><p className="text-[12px] text-muted">{e.contactEmail || ""}</p></td>
                      <td className="td"><Link href={`/sponsorships?employerId=${e.id}`} className="link">{e._count.sponsorships} record(s)</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        {can(ctx, "employers", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">Add Employer</h2>
            <form action={createEmployer} className="space-y-3">
              <Field label="Business Name" required><input name="name" required className="input" /></Field>
              <Field label="ABN"><input name="abn" className="input font-mono" /></Field>
              <Field label="Industry"><input name="industry" className="input" /></Field>
              <Field label="State"><input name="state" className="input" placeholder="NSW, VIC..." /></Field>
              <Field label="Contact Name"><input name="contactName" className="input" /></Field>
              <Field label="Contact Email"><input name="contactEmail" type="email" className="input" /></Field>
              <Field label="Contact Phone"><input name="contactPhone" className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white hover:bg-primary-hover">Add Employer</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
