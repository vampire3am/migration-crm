import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { InvoicesClient } from "./invoices-client";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const ctx = await requireStaff("finance");
  const sp = await searchParams;
  const [invoices, clients, cases, agency] = await Promise.all([
    db.invoice.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
    db.visaCase.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, number: true, subclassCode: true }, take: 200 }),
    db.agency.findUnique({ where: { id: ctx.agencyId }, select: { taxRate: true, currency: true } }),
  ]);

  return (
    <div>
      <PageHeader title="Invoices" subtitle="Sequential tax invoices with exact decimal calculations and PDF export" />
      <InvoicesClient
        invoices={invoices}
        clients={clients}
        cases={cases}
        defaultTaxRate={Number(agency?.taxRate ?? 10)}
        defaultCurrency={agency?.currency || "AUD"}
        openNew={sp.new === "1"}
        canCreate={can(ctx, "finance", "create")}
      />
    </div>
  );
}
