import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

async function checkOllama() {
  const url = process.env.OLLAMA_URL;
  if (!url) return { available: false, reason: "OLLAMA_URL is not configured in .env. Using deterministic local summaries." };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/api/tags`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return { available: false, reason: `Ollama returned HTTP ${res.status}` };
    const data = await res.json();
    return { available: true, models: (data.models || []).map((m: { name: string }) => m.name) as string[] };
  } catch {
    return { available: false, reason: "Ollama service is not reachable at OLLAMA_URL. Using deterministic fallback." };
  }
}

export default async function AiAssistantPage({ searchParams }: { searchParams: Promise<{ caseId?: string; task?: string }> }) {
  const ctx = await requireStaff("ai");
  const sp = await searchParams;
  const [status, cases] = await Promise.all([
    checkOllama(),
    db.visaCase.findMany({
      where: { agencyId: ctx.agencyId, archivedAt: null },
      include: { client: true },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);

  let output: string | null = null;
  const selectedCase = sp.caseId ? cases.find((c) => c.id === sp.caseId) : null;

  if (selectedCase) {
    const [docs, tasks] = await Promise.all([
      db.document.findMany({ where: { agencyId: ctx.agencyId, caseId: selectedCase.id, archivedAt: null } }),
      db.task.findMany({ where: { agencyId: ctx.agencyId, caseId: selectedCase.id, NOT: { status: "DONE" } } }),
    ]);
    const missing = docs.filter((d) => ["REQUIRED", "REQUESTED", "REJECTED"].includes(d.status)).map((d) => d.name);

    if (sp.task === "email") {
      output = `Subject: Update on your Subclass ${selectedCase.subclassCode} application (${selectedCase.number})\n\nDear ${selectedCase.client.firstName},\n\nYour visa case ${selectedCase.number} is currently at stage: ${selectedCase.stage}.\n${missing.length ? `\nOutstanding documents:\n- ${missing.join("\n- ")}\n` : "\nAll requested documents are currently received.\n"}\nPlease let us know if you have any questions.\n\nKind regards,\n${ctx.user.name}`;
    } else {
      output = [
        `CASE SUMMARY (${selectedCase.number})`,
        `Client: ${selectedCase.client.firstName} ${selectedCase.client.lastName} (${selectedCase.client.number})`,
        `Subclass: ${selectedCase.subclassCode} | Stage: ${selectedCase.stage} | Priority: ${selectedCase.priority}`,
        `Lodged: ${fmtDate(selectedCase.lodgedAt)} | TRN: ${selectedCase.trn || "Not recorded"}`,
        `Documents: ${docs.length} total, ${docs.filter((d) => d.status === "VERIFIED").length} verified, ${missing.length} pending (${missing.join(", ") || "None"})`,
        `Open Tasks (${tasks.length}): ${tasks.map((t) => t.title).join("; ") || "None"}`,
        `\n[NOTICE: Generated locally. Registered Migration Agent review is required before any migration advice or submission.]`,
      ].join("\n");
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Local AI & Deterministic Assistant" subtitle="Zero-cost local assistance — no client data leaves your machine" />
      <Card className="p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[13px] font-medium">Local LLM Status</p>
          <p className="text-[12px] text-muted">{status.available ? `Connected (${status.models?.join(", ") || "ready"})` : status.reason}</p>
        </div>
        <Badge tone={status.available ? "success" : "neutral"}>{status.available ? "Ollama Online" : "Deterministic Mode"}</Badge>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3">Generate Case Summary or Client Draft</h2>
          <form method="GET" className="space-y-3">
            <Field label="Select Visa Case" required>
              <select name="caseId" defaultValue={sp.caseId || ""} required className="input">
                <option value="">Choose a case...</option>
                {cases.map((c) => <option key={c.id} value={c.id}>{c.number} – {c.client.firstName} {c.client.lastName} (Subclass {c.subclassCode})</option>)}
              </select>
            </Field>
            <Field label="Assistant Action">
              <select name="task" defaultValue={sp.task || "summary"} className="input">
                <option value="summary">Structured Case & Missing Document Summary</option>
                <option value="email">Draft Client Status & Missing Docs Email</option>
              </select>
            </Field>
            <button type="submit" className="h-9 rounded-md bg-primary px-4 text-[13px] font-medium text-white">Generate</button>
          </form>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3">Output (Requires Human Review)</h2>
          {output ? (
            <pre className="whitespace-pre-wrap rounded border border-border bg-bg p-3 text-[12px] font-sans">{output}</pre>
          ) : (
            <p className="text-[13px] text-muted">Select a case and click Generate to produce a structured summary or email draft.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
