import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";

export default async function AuditPage() {
  const ctx = await requireStaff("audit");
  const logs = await db.auditLog.findMany({
    where: { agencyId: ctx.agencyId },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return (
    <div>
      <PageHeader title="Audit Logs" subtitle="Immutable record of authentication, document access, financial, and case actions" />
      <Card className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="border-b border-border bg-surface-2/60">
            <tr><th className="th">Timestamp</th><th className="th">Action</th><th className="th">Entity</th><th className="th">Summary</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="td text-[12px] text-muted whitespace-nowrap">{fmtDateTime(l.createdAt, ctx.user.timezone)}</td>
                <td className="td"><Badge>{l.action}</Badge></td>
                <td className="td text-[12px] font-mono">{l.entityType}</td>
                <td className="td">{l.summary || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
