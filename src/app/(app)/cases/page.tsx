import { db } from "@/lib/db";
import { can, requireStaff, scopeWhere } from "@/server/auth";
import { PageHeader, Pagination } from "@/components/ui";
import { CasesClient } from "./cases-client";

export default async function CasesPage({ searchParams }: {
  searchParams: Promise<{ q?: string; stage?: string; view?: string; page?: string; new?: string; clientId?: string }>;
}) {
  const ctx = await requireStaff("cases");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const pageSize = 25;
  const q = (sp.q || "").trim();

  const where: Record<string, unknown> = { ...scopeWhere(ctx, "case"), archivedAt: null };
  if (sp.stage) where.stage = sp.stage;
  if (q) {
    where.OR = [
      { number: { contains: q, mode: "insensitive" } },
      { subclassCode: { contains: q, mode: "insensitive" } },
      { trn: { contains: q, mode: "insensitive" } },
      { client: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }] } },
    ];
  }

  const [cases, total, wf, subclasses, clients, staff] = await Promise.all([
    db.visaCase.findMany({
      where, include: { client: { select: { id: true, number: true, firstName: true, lastName: true } } },
      orderBy: { updatedAt: "desc" }, skip: sp.view === "kanban" ? 0 : (page - 1) * pageSize, take: sp.view === "kanban" ? 150 : pageSize,
    }),
    db.visaCase.count({ where }),
    db.workflow.findFirst({ where: { agencyId: ctx.agencyId, isDefault: true }, include: { stages: { orderBy: { position: "asc" } } } }),
    db.visaSubclass.findMany({ where: { agencyId: ctx.agencyId, active: true }, orderBy: { code: "asc" } }),
    db.client.findMany({ where: { ...scopeWhere(ctx, "client"), archivedAt: null }, select: { id: true, number: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" }, take: 200 }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader title="Visa Cases" subtitle={`${total} active cases`} breadcrumbs={[{ label: "Migration" }, { label: "Visa Cases" }]} />
      <CasesClient
        cases={cases}
        stages={wf?.stages.map((s) => s.name) || []}
        subclasses={subclasses}
        clients={clients}
        staff={staff}
        view={sp.view === "kanban" ? "kanban" : "table"}
        initialQ={q}
        initialStage={sp.stage || ""}
        openNew={sp.new === "1"}
        defaultClientId={sp.clientId || ""}
        canCreate={can(ctx, "cases", "create")}
      />
      {sp.view !== "kanban" && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          prevHref={`/cases?page=${Math.max(1, page - 1)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
          nextHref={`/cases?page=${page + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
        />
      )}
    </div>
  );
}
