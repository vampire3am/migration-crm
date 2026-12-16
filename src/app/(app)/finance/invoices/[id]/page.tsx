import { notFound } from "next/navigation";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { InvoiceDetail } from "./invoice-detail";

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("finance");
  const { id } = await params;

  const inv = await db.invoice.findFirst({
    where: { id, agencyId: ctx.agencyId },
    include: { items: { orderBy: { position: "asc" } }, allocations: { include: { payment: true } } },
  });
  if (!inv) notFound();
  const client = await db.client.findUniqueOrThrow({ where: { id: inv.clientId } });
  const balance = Decimal.max(0, new Decimal(inv.total.toString()).minus(inv.paid.toString()).minus(inv.credited.toString())).toFixed(2);

  return (
    <div>
      <PageHeader
        title={`Invoice ${inv.number}`}
        subtitle={`${client.firstName} ${client.lastName} (${client.number})`}
        breadcrumbs={[{ label: "Invoices", href: "/finance/invoices" }, { label: inv.number }]}
        actions={<a href={`/api/invoices/${inv.id}/pdf`} className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Download PDF</a>}
      />
      <InvoiceDetail inv={inv} balance={balance} canPay={can(ctx, "finance", "create")} />
    </div>
  );
}
