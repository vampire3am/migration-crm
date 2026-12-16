import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export default async function FamilyPage() {
  const ctx = await requireStaff("clients");
  const relations = await db.familyRelationship.findMany({
    where: { agencyId: ctx.agencyId },
    include: {
      client: { select: { id: true, number: true, firstName: true, lastName: true } },
      related: { select: { id: true, number: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div>
      <PageHeader title="Family Members" subtitle="Linked family relationships and dependants across clients" />
      {relations.length === 0 ? (
        <EmptyState title="No family relationships yet" body="Open any client profile and use the Family tab to link partners, children, or dependants." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-surface-2/60">
              <tr><th className="th">Primary Client</th><th className="th">Relationship</th><th className="th">Family Member</th><th className="th">Dependant</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {relations.map((r) => (
                <tr key={r.id}>
                  <td className="td"><Link href={`/clients/${r.client.id}`} className="link">{r.client.firstName} {r.client.lastName} ({r.client.number})</Link></td>
                  <td className="td"><Badge>{r.relationship}</Badge></td>
                  <td className="td"><Link href={`/clients/${r.related.id}`} className="link">{r.related.firstName} {r.related.lastName} ({r.related.number})</Link></td>
                  <td className="td">{r.isDependant ? <Badge tone="info">Dependant</Badge> : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
