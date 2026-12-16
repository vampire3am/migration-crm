import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { syncNewsSources } from "@/server/news-sync";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { fmtDateTime, statusTone } from "@/lib/utils";

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const ctx = await requireStaff("news");
  const sp = await searchParams;
  const q = (sp.q || "").trim();

  const [articles, sources, activeCases] = await Promise.all([
    db.newsArticle.findMany({
      where: {
        agencyId: ctx.agencyId,
        ...(sp.category ? { category: sp.category } : {}),
        ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { summary: { contains: q, mode: "insensitive" } }] } : {}),
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 60,
    }),
    db.newsSource.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { name: "asc" } }),
    db.visaCase.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null, outcome: null }, select: { subclassCode: true } }),
  ]);

  const activeSubclasses = new Set(activeCases.map((c) => c.subclassCode));

  async function refreshFeeds() {
    "use server";
    const c = await requireStaff("news");
    await syncNewsSources(c.agencyId);
    revalidatePath("/news");
  }

  async function addSource(fd: FormData) {
    "use server";
    const c = await requireStaff("news", "create");
    const name = String(fd.get("name") || "").trim();
    const url = String(fd.get("url") || "").trim();
    if (!name || !url) return;
    await db.newsSource.create({
      data: { agencyId: c.agencyId, name, url, category: String(fd.get("category") || "Immigration announcements"), official: fd.get("official") === "on" },
    });
    revalidatePath("/news");
  }

  async function approveArticle(fd: FormData) {
    "use server";
    const c = await requireStaff("news", "approve");
    const id = String(fd.get("id"));
    await db.newsArticle.updateMany({
      where: { id, agencyId: c.agencyId },
      data: { verification: "VERIFIED", reviewedById: c.user.id, reviewedAt: new Date() },
    });
    revalidatePath("/news");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Migration Updates & Australian News"
        subtitle="RSS/Atom feeds with source health monitoring, agent verification, and affected-case tagging"
        actions={
          <form action={refreshFeeds}>
            <button type="submit" className="h-9 rounded-md bg-primary px-3 text-[13px] font-medium text-white hover:bg-primary-hover">
              Refresh Feeds Now
            </button>
          </form>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <form method="GET" className="flex flex-wrap gap-2">
            <input name="q" defaultValue={q} placeholder="Search news..." className="input !w-64" />
            <button type="submit" className="h-9 rounded-md border border-border bg-surface px-3 text-[13px] font-medium">Search</button>
          </form>

          {articles.length === 0 ? (
            <EmptyState title="No articles synced yet" body="Click 'Refresh Feeds Now' to fetch articles from configured Australian news and migration RSS feeds." />
          ) : (
            <div className="space-y-3">
              {articles.map((a) => {
                const matchedSubclasses = a.tags.filter((t) => activeSubclasses.has(t));
                return (
                  <Card key={a.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <a href={a.url} target="_blank" rel="noreferrer" className="text-[14px] font-semibold text-primary hover:underline">
                          {a.title}
                        </a>
                        <p className="mt-0.5 text-[12px] text-muted">{a.category} · {fmtDateTime(a.publishedAt || a.createdAt)}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {matchedSubclasses.length > 0 && <Badge tone="warning">Impacts Subclass {matchedSubclasses.join(", ")}</Badge>}
                        <Badge tone={statusTone(a.verification)}>{a.verification}</Badge>
                      </div>
                    </div>
                    {a.summary && <p className="mt-2 text-[13px] text-fg/90">{a.summary}</p>}
                    {can(ctx, "news", "approve") && a.verification !== "VERIFIED" && (
                      <form action={approveArticle} className="mt-2">
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" className="rounded border border-border px-2.5 py-1 text-[11px] hover:bg-surface-2">
                          Mark Reviewed & Verified
                        </button>
                      </form>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3">Feed Sources ({sources.length})</h2>
            <div className="divide-y divide-border text-[12px]">
              {sources.map((s) => (
                <div key={s.id} className="py-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-fg">{s.name}</span>
                    <Badge tone={s.lastError ? "danger" : s.lastSuccessAt ? "success" : "neutral"}>
                      {s.lastError ? "Error" : s.lastSuccessAt ? "Healthy" : "Pending"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted">{s.category}</p>
                  {s.lastError && <p className="mt-0.5 text-[11px] text-danger">{s.lastError}</p>}
                  {s.lastSuccessAt && <p className="text-[11px] text-muted">Last sync: {fmtDateTime(s.lastSuccessAt)}</p>}
                </div>
              ))}
            </div>
          </Card>

          {can(ctx, "news", "create") && (
            <Card className="p-4">
              <h2 className="mb-3">Add RSS / Atom Source</h2>
              <form action={addSource} className="space-y-3">
                <Field label="Source Name" required><input name="name" required className="input" /></Field>
                <Field label="Feed URL" required><input name="url" type="url" required className="input" placeholder="https://..." /></Field>
                <Field label="Category"><input name="category" defaultValue="Immigration announcements" className="input" /></Field>
                <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" name="official" /> Official Government / Authority Source</label>
                <button type="submit" className="h-9 w-full rounded-md border border-border bg-surface-2 text-[13px] font-medium">Add Source</button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
