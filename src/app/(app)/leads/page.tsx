import { db } from "@/lib/db";
import { can, requireStaff, scopeWhere } from "@/server/auth";
import { PageHeader, Pagination } from "@/components/ui";
import { LeadsClient } from "./leads-client";

export default async function LeadsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; stage?: string; view?: string; page?: string; new?: string }>;
}) {
  const ctx = await requireStaff("leads");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const pageSize = 25;
  const q = (sp.q || "").trim();

  const where: Record<string, unknown> = { ...scopeWhere(ctx, "lead"), archivedAt: null };
  if (sp.stage) where.stage = sp.stage;
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { number: { contains: q, mode: "insensitive" } },
    ];
  }

  const [leads, total, stages, staff, partners, agency] = await Promise.all([
    db.lead.findMany({ where, orderBy: { createdAt: "desc" }, skip: sp.view === "kanban" ? 0 : (page - 1) * pageSize, take: sp.view === "kanban" ? 150 : pageSize }),
    db.lead.count({ where }),
    db.pipelineStage.findMany({ where: { agencyId: ctx.agencyId, pipeline: "LEAD" }, orderBy: { position: "asc" } }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.referralPartner.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.agency.findUnique({ where: { id: ctx.agencyId }, select: { publicKey: true, publicFormEnabled: true } }),
  ]);

  const makeHref = (p: number) => `/leads?page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}${sp.stage ? `&stage=${encodeURIComponent(sp.stage)}` : ""}`;

  return (
    <div>
      <PageHeader
        title="Leads"
        subtitle={`${total} active enquiries`}
        breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Leads" }]}
      />
      <LeadsClient
        leads={leads}
        stages={stages.map((s) => s.name)}
        staff={staff}
        partners={partners}
        view={sp.view === "kanban" ? "kanban" : "table"}
        initialQ={q}
        initialStage={sp.stage || ""}
        openNew={sp.new === "1"}
        canCreate={can(ctx, "leads", "create")}
        canEdit={can(ctx, "leads", "edit")}
        canConvert={can(ctx, "clients", "create")}
        publicEnquiryUrl={agency?.publicFormEnabled ? `/enquiry/${agency.publicKey}` : null}
      />
      {sp.view !== "kanban" && <Pagination page={page} pageSize={pageSize} total={total} prevHref={makeHref(Math.max(1, page - 1))} nextHref={makeHref(page + 1)} />}
    </div>
  );
}
