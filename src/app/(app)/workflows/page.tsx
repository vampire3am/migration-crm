import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";

export default async function WorkflowsPage() {
  const ctx = await requireStaff("references");
  const workflows = await db.workflow.findMany({
    where: { agencyId: ctx.agencyId },
    include: { stages: { orderBy: { position: "asc" } } },
  });

  return (
    <div>
      <PageHeader title="Workflows" subtitle="Configured visa case stages, approval checkpoints, and automated tasks" />
      <div className="space-y-4">
        {workflows.map((wf) => (
          <Card key={wf.id} className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2>{wf.name}</h2>
              {wf.isDefault && <Badge tone="primary">Default</Badge>}
            </div>
            <div className="divide-y divide-border text-[13px]">
              {wf.stages.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium">{s.position + 1}. {s.name}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {s.requiresDocsVerified && <Badge tone="warning">Docs Verified Required</Badge>}
                    {s.requiresApproval && <Badge tone="info">Approval Required</Badge>}
                    {s.isTerminal && <Badge>Terminal</Badge>}
                    {s.autoTasks.length > 0 && <Badge tone="neutral">{s.autoTasks.length} auto-task(s)</Badge>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
