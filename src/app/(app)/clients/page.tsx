import { db } from "@/lib/db";
import { can, requireStaff, scopeWhere } from "@/server/auth";
import { PageHeader, Pagination } from "@/components/ui";
import { ClientsList } from "./clients-list";

export default async function ClientsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; new?: string }>;
}) {
  const ctx = await requireStaff("clients");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || 1));
  const pageSize = 25;
  const q = (sp.q || "").trim();

  const where: Record<string, unknown> = { ...scopeWhere(ctx, "client"), archivedAt: null };
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { number: { contains: q, mode: "insensitive" } },
      { currentVisa: { contains: q, mode: "insensitive" } },
    ];
  }

  const [clients, total, staff] = await Promise.all([
    db.client.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    db.client.count({ where }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader title="Clients" subtitle={`${total} client profiles`} breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Clients" }]} />
      <ClientsList clients={clients} staff={staff} initialQ={q} openNew={sp.new === "1"} canCreate={can(ctx, "clients", "create")} />
      <Pagination
        page={page}
        pageSize={pageSize}
        total={total}
        prevHref={`/clients?page=${Math.max(1, page - 1)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
        nextHref={`/clients?page=${page + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
      />
    </div>
  );
}
