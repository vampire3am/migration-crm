import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireStaff, scopeWhere } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { ClientTabs } from "./client-tabs";

export default async function ClientProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("clients");
  const { id } = await params;

  const client = await db.client.findFirst({
    where: { id, ...scopeWhere(ctx, "client") },
    include: {
      passports: true,
      addresses: true,
      education: true,
      employment: true,
      englishTests: true,
      history: true,
      relationsFrom: { include: { related: { select: { id: true, number: true, firstName: true, lastName: true } } } },
      cases: { orderBy: { createdAt: "desc" } },
      consents: true,
    },
  });
  if (!client) notFound();

  const [documents, assessments, tasks, appointments, invoices, agreements, activities, staff, portalUser, allClients] = await Promise.all([
    db.document.findMany({ where: { agencyId: ctx.agencyId, clientId: id, archivedAt: null }, orderBy: { createdAt: "desc" } }),
    db.assessment.findMany({ where: { agencyId: ctx.agencyId, clientId: id }, orderBy: { createdAt: "desc" } }),
    db.task.findMany({ where: { agencyId: ctx.agencyId, clientId: id }, orderBy: { dueAt: "asc" } }),
    db.appointment.findMany({ where: { agencyId: ctx.agencyId, clientId: id }, orderBy: { startAt: "desc" } }),
    can(ctx, "finance") ? db.invoice.findMany({ where: { agencyId: ctx.agencyId, clientId: id }, orderBy: { issueDate: "desc" } }) : [],
    db.agreement.findMany({ where: { agencyId: ctx.agencyId, clientId: id }, orderBy: { createdAt: "desc" } }),
    db.activity.findMany({ where: { agencyId: ctx.agencyId, entityType: "CLIENT", entityId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.user.findMany({ where: { agencyId: ctx.agencyId, status: "ACTIVE", NOT: { role: "CLIENT" } }, select: { id: true, name: true } }),
    db.user.findFirst({ where: { clientId: id }, select: { id: true, email: true, status: true, lastLoginAt: true } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null, NOT: { id } }, select: { id: true, number: true, firstName: true, lastName: true }, take: 200 }),
  ]);

  return (
    <div>
      <PageHeader
        title={`${client.firstName} ${client.lastName}`}
        subtitle={`${client.number}${client.nationality ? ` · ${client.nationality}` : ""}${client.currentVisa ? ` · ${client.currentVisa}` : ""}`}
        breadcrumbs={[{ label: "Clients", href: "/clients" }, { label: client.number }]}
      />
      <ClientTabs
        client={client}
        documents={documents}
        assessments={assessments}
        tasks={tasks}
        appointments={appointments}
        invoices={invoices}
        agreements={agreements}
        activities={activities}
        staff={staff}
        portalUser={portalUser}
        otherClients={allClients}
        canEdit={can(ctx, "clients", "edit")}
      />
    </div>
  );
}
