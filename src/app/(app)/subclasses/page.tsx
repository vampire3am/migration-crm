import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDate, statusTone } from "@/lib/utils";

export default async function SubclassesPage() {
  const ctx = await requireStaff("references");
  const subclasses = await db.visaSubclass.findMany({ where: { agencyId: ctx.agencyId }, orderBy: [{ category: "asc" }, { code: "asc" }] });

  async function verifySubclass(fd: FormData) {
    "use server";
    const c = await requireStaff("references", "approve");
    const id = String(fd.get("id"));
    await db.visaSubclass.update({
      where: { id, agencyId: c.agencyId },
      data: { verification: "VERIFIED", verifiedAt: new Date(), verifiedById: c.user.id },
    });
    revalidatePath("/subclasses");
  }

  return (
    <div>
      <PageHeader
        title="Visa Subclasses"
        subtitle="Configurable Australian visa subclasses. Verify against Department of Home Affairs before marking active/verified."
      />
      <Card className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="border-b border-border bg-surface-2/60">
            <tr><th className="th">Subclass</th><th className="th">Name</th><th className="th">Category</th><th className="th">Streams</th><th className="th">Verification</th><th className="th text-right">Action</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {subclasses.map((s) => (
              <tr key={s.id}>
                <td className="td font-mono font-semibold">{s.code}</td>
                <td className="td">{s.name}</td>
                <td className="td text-muted">{s.category}</td>
                <td className="td text-[12px] text-muted">{s.streams.join(", ") || "—"}</td>
                <td className="td">
                  <Badge tone={statusTone(s.verification)}>{s.verification}</Badge>
                  {s.verifiedAt && <span className="ml-2 text-[11px] text-muted">{fmtDate(s.verifiedAt)}</span>}
                </td>
                <td className="td text-right">
                  {can(ctx, "references", "approve") && s.verification !== "VERIFIED" && (
                    <form action={verifySubclass}>
                      <input type="hidden" name="id" value={s.id} />
                      <button type="submit" className="rounded border border-border px-2.5 py-1 text-[12px] hover:bg-surface-2">Mark Verified</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
