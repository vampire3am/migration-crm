import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireStaff("knowledge");
  const sp = await searchParams;
  const q = (sp.q || "").trim();

  const articles = await db.knowledgeArticle.findMany({
    where: {
      agencyId: ctx.agencyId,
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: { updatedAt: "desc" },
  });

  async function createArticle(fd: FormData) {
    "use server";
    const c = await requireStaff("knowledge", "create");
    const title = String(fd.get("title") || "").trim();
    const body = String(fd.get("body") || "").trim();
    if (!title || !body) return;
    await db.knowledgeArticle.create({
      data: {
        agencyId: c.agencyId, title, body,
        category: String(fd.get("category") || "General"),
        tags: String(fd.get("tags") || "").split(",").map((t) => t.trim()).filter(Boolean),
        sourceUrl: String(fd.get("sourceUrl") || "") || null,
        createdById: c.user.id,
      },
    });
    revalidatePath("/knowledge");
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Knowledge Base" subtitle="Internal practice guides, policy notes, and SOPs" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <form method="GET" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="Search knowledge base..." className="input !w-64" />
            <button type="submit" className="h-9 rounded-md border border-border bg-surface px-3 text-[13px] font-medium">Search</button>
          </form>
          {articles.length === 0 ? <EmptyState title="No articles yet" body="Add internal practice notes or SOPs on the right." /> : (
            <div className="space-y-3">
              {articles.map((a) => (
                <Card key={a.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold">{a.title}</h2>
                    <Badge>{a.category}</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-[13px] text-fg/90">{a.body}</p>
                  <p className="mt-2 text-[11px] text-muted">Updated {fmtDate(a.updatedAt)}</p>
                </Card>
              ))}
            </div>
          )}
        </div>
        {can(ctx, "knowledge", "create") && (
          <Card className="p-4 h-fit">
            <h2 className="mb-3">New Article</h2>
            <form action={createArticle} className="space-y-3">
              <Field label="Title" required><input name="title" required className="input" /></Field>
              <Field label="Category"><input name="category" defaultValue="Skilled Migration" className="input" /></Field>
              <Field label="Content" required><textarea name="body" required rows={6} className="input" /></Field>
              <Field label="Source URL (optional)"><input name="sourceUrl" type="url" className="input" /></Field>
              <button type="submit" className="h-9 w-full rounded-md bg-primary text-[13px] font-medium text-white">Publish Article</button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
