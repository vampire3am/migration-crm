"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { Badge, Button, Card, Field } from "@/components/ui";
import { fmtDate, statusTone } from "@/lib/utils";

type Rule = {
  id: string; factor: string; option: string; points: number; verification: string; sourceUrl: string | null; version: string;
};

export function PointsCalculator({
  rules, clients, defaultClientId, saved, canApprove, saveAction, approveRulesAction,
}: {
  rules: Rule[];
  clients: { id: string; firstName: string; lastName: string; number: string }[];
  defaultClientId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  saved: any[];
  canApprove: boolean;
  saveAction: (fd: FormData) => Promise<void>;
  approveRulesAction: () => Promise<void>;
}) {
  const router = useRouter();
  const byFactor = React.useMemo(() => {
    const m: Record<string, Rule[]> = {};
    for (const r of rules) (m[r.factor] ||= []).push(r);
    return m;
  }, [rules]);

  const unverifiedCount = rules.filter((r) => r.verification !== "VERIFIED").length;
  const [answers, setAnswers] = React.useState<Record<string, string>>({
    age: "25-32",
    english: "Competent",
    overseasWork: "Less than 3 years",
    australianWork: "Less than 1 year",
    education: "Bachelor or Masters degree",
    specialistEducation: "",
    australianStudy: "",
    regionalStudy: "",
    professionalYear: "",
    communityLanguage: "",
    partner: "Single or partner is Australian citizen/PR",
  });

  const pts = (factor: string, opt: string) => byFactor[factor]?.find((r) => r.option === opt)?.points ?? 0;

  const capRule = byFactor.employmentCap?.[0]?.points ?? 20;
  const employmentPts = Math.min(capRule, pts("overseasWork", answers.overseasWork) + pts("australianWork", answers.australianWork));
  const basePts =
    pts("age", answers.age) +
    pts("english", answers.english) +
    employmentPts +
    pts("education", answers.education) +
    (answers.specialistEducation ? pts("specialistEducation", "Yes") : 0) +
    (answers.australianStudy ? pts("australianStudy", "Yes") : 0) +
    (answers.regionalStudy ? pts("regionalStudy", "Yes") : 0) +
    (answers.professionalYear ? pts("professionalYear", "Yes") : 0) +
    (answers.communityLanguage ? pts("communityLanguage", "Yes") : 0) +
    pts("partner", answers.partner);

  const s189 = basePts;
  const s190 = basePts + (byFactor.stateNomination?.[0]?.points ?? 5);
  const s491 = basePts + (byFactor.regionalNomination?.[0]?.points ?? 15);
  const passMark = byFactor.passMark?.[0]?.points ?? 65;

  const opportunities: string[] = [];
  if (pts("english", answers.english) < 20) opportunities.push("Superior English could add +10 or +20 points.");
  if (!answers.communityLanguage) opportunities.push("NAATI CCL credentialed community language adds +5 points.");
  if (!answers.professionalYear) opportunities.push("Eligible Professional Year in Australia adds +5 points.");

  return (
    <div className="space-y-6">
      {unverifiedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-[13px]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="font-semibold text-fg">Preliminary Calculation Only ({unverifiedCount} rule(s) pending verification)</p>
              <p className="text-muted">Definitive assessments are blocked until a Registered Migration Agent verifies the points rules against Home Affairs Schedule 6D.</p>
            </div>
          </div>
          {canApprove && (
            <form action={async () => { await approveRulesAction(); router.refresh(); }}>
              <Button type="submit" size="sm" variant="outline"><CheckCircle className="h-3.5 w-3.5" /> Verify All Rules</Button>
            </form>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <h2 className="mb-3">Points Factors</h2>
          <form action={saveAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="estimated" value={s189} />
            <input type="hidden" name="answersJson" value={JSON.stringify(answers)} />
            <input type="hidden" name="resultsJson" value={JSON.stringify({ s189, s190, s491, passMark, verifiedRules: unverifiedCount === 0 })} />

            <Field label="Client (optional)">
              <select name="clientId" defaultValue={defaultClientId} className="input">
                <option value="">Standalone scenario</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.number})</option>)}
              </select>
            </Field>
            <Field label="Assessment Title" required>
              <input name="title" required defaultValue="Skilled Migration Points Assessment" className="input" />
            </Field>

            <Field label="Age">
              <select value={answers.age} onChange={(e) => setAnswers({ ...answers, age: e.target.value })} className="input">
                {(byFactor.age || []).map((r) => <option key={r.id} value={r.option}>{r.option} ({r.points} pts)</option>)}
              </select>
            </Field>
            <Field label="English Proficiency">
              <select value={answers.english} onChange={(e) => setAnswers({ ...answers, english: e.target.value })} className="input">
                {(byFactor.english || []).map((r) => <option key={r.id} value={r.option}>{r.option} ({r.points} pts)</option>)}
              </select>
            </Field>
            <Field label="Overseas Skilled Employment">
              <select value={answers.overseasWork} onChange={(e) => setAnswers({ ...answers, overseasWork: e.target.value })} className="input">
                {(byFactor.overseasWork || []).map((r) => <option key={r.id} value={r.option}>{r.option} ({r.points} pts)</option>)}
              </select>
            </Field>
            <Field label="Australian Skilled Employment">
              <select value={answers.australianWork} onChange={(e) => setAnswers({ ...answers, australianWork: e.target.value })} className="input">
                {(byFactor.australianWork || []).map((r) => <option key={r.id} value={r.option}>{r.option} ({r.points} pts)</option>)}
              </select>
            </Field>
            <Field label="Educational Qualification">
              <select value={answers.education} onChange={(e) => setAnswers({ ...answers, education: e.target.value })} className="input">
                {(byFactor.education || []).map((r) => <option key={r.id} value={r.option}>{r.option} ({r.points} pts)</option>)}
              </select>
            </Field>
            <Field label="Partner Qualifications">
              <select value={answers.partner} onChange={(e) => setAnswers({ ...answers, partner: e.target.value })} className="input">
                {(byFactor.partner || []).map((r) => <option key={r.id} value={r.option}>{r.option} ({r.points} pts)</option>)}
              </select>
            </Field>

            <div className="sm:col-span-2 grid gap-2 sm:grid-cols-3 pt-1 text-[13px]">
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!answers.australianStudy} onChange={(e) => setAnswers({ ...answers, australianStudy: e.target.checked ? "Yes" : "" })} /> Australian Study (+5)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!answers.regionalStudy} onChange={(e) => setAnswers({ ...answers, regionalStudy: e.target.checked ? "Yes" : "" })} /> Regional Study (+5)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!answers.specialistEducation} onChange={(e) => setAnswers({ ...answers, specialistEducation: e.target.checked ? "Yes" : "" })} /> Specialist STEM (+10)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!answers.professionalYear} onChange={(e) => setAnswers({ ...answers, professionalYear: e.target.checked ? "Yes" : "" })} /> Professional Year (+5)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!answers.communityLanguage} onChange={(e) => setAnswers({ ...answers, communityLanguage: e.target.checked ? "Yes" : "" })} /> NAATI CCL (+5)</label>
            </div>

            <div className="sm:col-span-2 pt-2">
              <Button type="submit">Save Assessment</Button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-4 space-y-3">
            <h2>Pathway Comparison</h2>
            <div className="space-y-2 text-[13px]">
              <div className="flex items-center justify-between rounded-md border border-border p-2.5">
                <div><p className="font-semibold">Subclass 189</p><p className="text-[11px] text-muted">Skilled Independent</p></div>
                <Badge tone={s189 >= passMark ? "success" : "warning"}>{s189} pts</Badge>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-2.5">
                <div><p className="font-semibold">Subclass 190 (+5)</p><p className="text-[11px] text-muted">State Nominated</p></div>
                <Badge tone={s190 >= passMark ? "success" : "warning"}>{s190} pts</Badge>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-2.5">
                <div><p className="font-semibold">Subclass 491 (+15)</p><p className="text-[11px] text-muted">Regional Provisional</p></div>
                <Badge tone={s491 >= passMark ? "success" : "warning"}>{s491} pts</Badge>
              </div>
            </div>
            <p className="text-[11px] text-muted">
              Combined employment points capped at {capRule}. Preliminary estimate only — does not constitute formal migration advice.
            </p>
          </Card>

          {opportunities.length > 0 && (
            <Card className="p-4">
              <h2 className="mb-2">Improvement Opportunities</h2>
              <ul className="list-disc pl-4 space-y-1 text-[12px] text-muted">
                {opportunities.map((o) => <li key={o}>{o}</li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <Card className="p-4">
        <h2 className="mb-3">Saved Assessments ({saved.length})</h2>
        {saved.length === 0 ? <p className="text-[13px] text-muted">No saved assessments yet.</p> : (
          <div className="divide-y divide-border text-[13px]">
            {saved.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-[12px] text-muted">Saved {fmtDate(a.createdAt)} · {a.preliminary ? "Preliminary" : "Verified"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(a.preliminary ? "PENDING" : "VERIFIED")}>{a.estimated} pts (189)</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
