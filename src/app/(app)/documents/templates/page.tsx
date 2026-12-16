import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";

export default async function DocumentTemplatesPage() {
  const ctx = await requireStaff("documents");
  const templates = await db.checklistTemplate.findMany({
    where: { agencyId: ctx.agencyId },
    include: { items: { orderBy: { position: "asc" } } },
    orderBy: { name: "asc" },
  });

  return (
    <div>
      <PageHeader title="Document Checklist Templates" subtitle="Configurable document requirements by visa subclass and applicant type" />
      <div className="grid gap-4 lg:grid-cols-2">
        {templates.map((t) => (
          <Card key={t.id} className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2>{t.name}</h2>
              <div className="flex gap-1.5">
                <Badge>{t.appliesTo}</Badge>
                {t.subclassCode && <Badge tone="info">Subclass {t.subclassCode}</Badge>}
              </div>
            </div>
            <ul className="divide-y divide-border text-[13px]">
              {t.items.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-1.5">
                  <span>{i.name}</span>
                  <span className="text-[11px] text-muted">{i.category}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
