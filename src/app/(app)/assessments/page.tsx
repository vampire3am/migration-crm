import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { PointsCalculator } from "./calculator";

export default async function AssessmentsPage({ searchParams }: { searchParams: Promise<{ clientId?: string }> }) {
  const ctx = await requireStaff("assessments");
  const sp = await searchParams;

  const [rules, clients, saved] = await Promise.all([
    db.assessmentRule.findMany({ where: { agencyId: ctx.agencyId, active: true }, orderBy: { position: "asc" } }),
    db.client.findMany({ where: { agencyId: ctx.agencyId, archivedAt: null }, select: { id: true, firstName: true, lastName: true, number: true }, take: 200 }),
    db.assessment.findMany({ where: { agencyId: ctx.agencyId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  async function saveAssessment(fd: FormData) {
    "use server";
    const c = await requireStaff("assessments", "create");
    const title = String(fd.get("title") || "Points Assessment");
    const estimated = Number(fd.get("estimated") || 0);
    const answers = JSON.parse(String(fd.get("answersJson") || "{}"));
    const results = JSON.parse(String(fd.get("resultsJson") || "{}"));
    const unverified = await db.assessmentRule.count({ where: { agencyId: c.agencyId, active: true, NOT: { verification: "VERIFIED" } } });
    await db.assessment.create({
      data: {
        agencyId: c.agencyId,
        clientId: String(fd.get("clientId") || "") || null,
        title,
        answers,
        results,
        estimated,
        preliminary: unverified > 0,
        createdById: c.user.id,
      },
    });
    revalidatePath("/assessments");
  }

  async function approveAllRules() {
    "use server";
    const c = await requireStaff("assessments", "approve");
    await db.assessmentRule.updateMany({
      where: { agencyId: c.agencyId },
      data: { verification: "VERIFIED", verifiedAt: new Date(), reviewerId: c.user.id },
    });
    revalidatePath("/assessments");
  }

  return (
    <div>
      <PageHeader title="PR Points & Eligibility Calculator" subtitle="Configurable 189 / 190 / 491 points engine with rule verification tracking" />
      <PointsCalculator
        rules={rules}
        clients={clients}
        defaultClientId={sp.clientId || ""}
        saved={saved}
        canApprove={can(ctx, "assessments", "approve")}
        saveAction={saveAssessment}
        approveRulesAction={approveAllRules}
      />
    </div>
  );
}
