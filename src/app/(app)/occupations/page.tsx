import { statusTone } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import Papa from "papaparse";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";

export default async function OccupationsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireStaff("occupations");
  const sp = await searchParams;
  const q = (sp.q || "").trim();

  const [occupations, authorities] = await Promise.all([
    db.occupation.findMany({
      where: {
        agencyId: ctx.agencyId,
        ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }] } : {}),
      },
      orderBy: { code: "asc" },
      take: 150,
    }),
    db.assessingAuthority.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { code: "asc" } }),
  ]);

  async function addOccupation(fd: FormData) {
    "use server";
    const c = await requireStaff("occupations", "create");
    const code = String(fd.get("code") || "").trim();
    const title = String(fd.get("title") || "").trim();
    if (!code || !title) return;
    await db.occupation.upsert({
      where: { agencyId_code_classification: { agencyId: c.agencyId, code, classification: "ANZSCO" } },
      update: { title, authorityCode: String(fd.get("authorityCode") || "") || null, lists: String(fd.get("lists") || "").split(",").map((s) => s.trim()).filter(Boolean) },
      create: { agencyId: c.agencyId, code, title, authorityCode: String(fd.get("authorityCode") || "") || null, lists: String(fd.get("lists") || "").split(",").map((s) => s.trim()).filter(Boolean) },
    });
    revalidatePath("/occupations");
  }

  async function importCsv(fd: FormData) {
    "use server";
    const c = await requireStaff("occupations", "create");
    const file = fd.get("csv");
    if (!(file instanceof File)) return;
    const text = await file.text();
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
    for (const row of parsed.data.slice(0, 500)) {
      const code = (row.code || row.Code || "").trim();
      const title = (row.title || row.Title || "").trim();
      if (!code || !title) continue;
      await db.occupation.upsert({
        where: { agencyId_code_classification: { agencyId: c.agencyId, code, classification: "ANZSCO" } },
        update: { title, authorityCode: row.authority || row.Authority || null },
        create: { agencyId: c.agencyId, code, title, authorityCode: row.authority || row.Authority || null, lists: (row.lists || "").split(";").filter(Boolean) },
      });
    }
    revalidatePath("/occupations");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Occupations & Assessing Authorities" subtitle="ANZSCO/OSCA occupation directory with CSV import" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <form method="GET" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="Search code or title..." className="input !w-64" />
            <button type="submit" className="h-9 rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Search</button>
          </form>
          {occupations.length === 0 ? (
            <EmptyState title="No occupations loaded" body="Add an occupation manually or import a verified CSV (columns: code, title, authority, lists)." />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead className="border-b border-border bg-surface-2/60">
                  <tr><th className="th">Code</th><th className="th">Title</th><th className="th">Authority</th><th className="th">Lists</th><th className="th">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {occupations.map((o) => (
                    <tr key={o.id}>
                      <td className="td font-mono font-medium">{o.code}</td>
                      <td className="td">{o.title}</td>
                      <td className="td">{o.authorityCode || "—"}</td>
                      <td className="td text-[12px] text-muted">{o.lists.join(", ") || "—"}</td>
                      <td className="td"><Badge tone={statusTone(o.verification)}>{o.verification}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {can(ctx, "occupations", "create") && (
            <>
              <Card className="p-4">
                <h2 className="mb-3">Add Occupation</h2>
                <form action={addOccupation} className="space-y-3">
                  <Field label="ANZSCO Code" required><input name="code" required className="input font-mono" placeholder="261313" /></Field>
                  <Field label="Title" required><input name="title" required className="input" placeholder="Software Engineer" /></Field>
                  <Field label="Assessing Authority">
                    <select name="authorityCode" className="input">
                      <option value="">Select...</option>
                      {authorities.map((a) => <option key={a.id} value={a.code}>{a.code} – {a.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Lists (comma-separated)"><input name="lists" className="input" placeholder="MLTSSL, STSOL" /></Field>
                  <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Save Occupation</button>
                </form>
              </Card>
              <Card className="p-4">
                <h2 className="mb-2">Import Verified CSV</h2>
                <form action={importCsv} className="space-y-2">
                  <input type="file" name="csv" accept=".csv" required className="input !h-auto py-1.5" />
                  <button type="submit" className="h-9 w-full rounded-md border border-border bg-surface-2 text-[13px] font-medium">Import CSV</button>
                </form>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
