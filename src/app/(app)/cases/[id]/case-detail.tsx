"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addCorrespondenceAction, archiveCaseAction, generateChecklistAction, recordDecisionAction, transitionCaseStageAction,
} from "@/server/actions/cases";
import { runAction, useAction } from "@/components/action-form";
import { Badge, Button, Card, Field } from "@/components/ui";
import { fmtDate, fmtDateTime, statusTone } from "@/lib/utils";

export function CaseDetail({
  visaCase, stages, docs, tasks, correspondence, deadlines, canEdit, canApprove, canArchive,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  visaCase: any; stages: string[]; docs: any[]; tasks: any[]; correspondence: any[]; deadlines: any[];
  canEdit: boolean; canApprove: boolean; canArchive: boolean;
}) {
  const router = useRouter();
  const [selectedStage, setSelectedStage] = React.useState(visaCase.stage);
  const stageAct = useAction(transitionCaseStageAction, { onSuccess: () => router.refresh() });
  const decAct = useAction(recordDecisionAction, { onSuccess: () => router.refresh() });
  const corrAct = useAction(addCorrespondenceAction, { onSuccess: () => router.refresh() });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold">Case Overview</h2>
              <p className="text-[12px] text-muted">
                Client: <Link href={`/clients/${visaCase.client.id}`} className="link">{visaCase.client.firstName} {visaCase.client.lastName}</Link>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={statusTone(visaCase.stage)}>{visaCase.stage}</Badge>
              {visaCase.outcome && <Badge tone={statusTone(visaCase.outcome)}>{visaCase.outcome}</Badge>}
            </div>
          </div>

          <div className="grid gap-2 text-[13px] sm:grid-cols-3">
            <div><span className="text-muted">TRN:</span> <span className="font-mono">{visaCase.trn || "—"}</span></div>
            <div><span className="text-muted">Lodged:</span> {fmtDate(visaCase.lodgedAt)}</div>
            <div><span className="text-muted">Decision:</span> {fmtDate(visaCase.decisionDate)}</div>
          </div>

          {canEdit && !visaCase.archivedAt && (
            <form action={stageAct.formAction} className="rounded-lg border border-border bg-surface-2/40 p-3 space-y-2.5">
              <input type="hidden" name="caseId" value={visaCase.id} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Move to Stage">
                  <select name="toStage" value={selectedStage} onChange={(e) => setSelectedStage(e.target.value)} className="input">
                    {stages.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="Note"><input name="note" className="input" placeholder="Optional stage note" /></Field>
              </div>
              {selectedStage === "Lodged" && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Field label="TRN"><input name="trn" defaultValue={visaCase.trn || ""} className="input font-mono" /></Field>
                  <Field label="External Lodgement Evidence / Ref" required>
                    <input name="lodgementEvidence" defaultValue={visaCase.lodgementEvidence || ""} required className="input" placeholder="ImmiAccount submission ref" />
                  </Field>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="submit" size="sm" loading={stageAct.pending}>Update Stage</Button>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={async () => { await runAction(() => generateChecklistAction(visaCase.id)); router.refresh(); }}>
                    Generate Document Checklist
                  </Button>
                  {canArchive && (
                    <Button type="button" size="sm" variant="ghost" onClick={async () => { await runAction(() => archiveCaseAction(visaCase.id)); router.push("/cases"); }}>
                      Archive Case
                    </Button>
                  )}
                </div>
              </div>
            </form>
          )}

          <div>
            <h3 className="mb-2 text-[13px] font-semibold">Documents ({docs.length})</h3>
            {docs.length === 0 ? <p className="text-[13px] text-muted">No documents yet. Click &quot;Generate Document Checklist&quot; above.</p> : (
              <div className="divide-y divide-border text-[13px]">
                {docs.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-1.5">
                    <span>{d.name} <span className="text-[11px] text-muted">({d.category})</span></span>
                    <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2"><Link href={`/documents?caseId=${visaCase.id}`} className="link text-[12px]">Open in Document Manager →</Link></div>
          </div>
        </Card>

        <div className="space-y-4">
          {canApprove && (
            <Card className="p-4">
              <h2 className="mb-3">Record Decision</h2>
              <form action={decAct.formAction} className="space-y-2.5">
                <input type="hidden" name="caseId" value={visaCase.id} />
                <Field label="Outcome" required>
                  <select name="outcome" defaultValue={visaCase.outcome || "GRANTED"} className="input">
                    <option value="GRANTED">Granted</option>
                    <option value="REFUSED">Refused</option>
                    <option value="WITHDRAWN">Withdrawn</option>
                  </select>
                </Field>
                <Field label="Decision Date" required><input name="decisionDate" type="date" required className="input" /></Field>
                <Field label="Grant Number (if granted)"><input name="grantNumber" className="input font-mono" /></Field>
                <Field label="Review Deadline (if refused)"><input name="reviewDeadline" type="date" className="input" /></Field>
                <Field label="Details"><textarea name="details" className="input" /></Field>
                <Button type="submit" size="sm" loading={decAct.pending} className="w-full">Save Decision</Button>
              </form>
            </Card>
          )}

          <Card className="p-4">
            <h2 className="mb-2">Stage History</h2>
            <div className="space-y-2 text-[12px]">
              {visaCase.stageHistory.map((h: { id: string; fromStage: string | null; toStage: string; note: string | null; createdAt: Date }) => (
                <div key={h.id} className="border-l-2 border-primary/40 pl-2.5">
                  <p className="font-medium text-fg">{h.fromStage ? `${h.fromStage} → ${h.toStage}` : h.toStage}</p>
                  {h.note && <p className="text-muted">{h.note}</p>}
                  <p className="text-[11px] text-muted">{fmtDateTime(h.createdAt)}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <h2>Government Correspondence & Requests</h2>
          {correspondence.map((cr) => (
            <div key={cr.id} className="flex items-center justify-between border-b border-border pb-2 text-[13px]">
              <div><p className="font-medium">{cr.kind}: {cr.subject}</p><p className="text-[12px] text-muted">Received {fmtDate(cr.receivedAt)}</p></div>
              {cr.dueDate && <Badge tone="warning">Due {fmtDate(cr.dueDate)}</Badge>}
            </div>
          ))}
          {canEdit && (
            <form action={corrAct.formAction} className="grid gap-2 pt-2 sm:grid-cols-2">
              <input type="hidden" name="caseId" value={visaCase.id} />
              <Field label="Type"><select name="kind" className="input"><option value="RFI">RFI (s56)</option><option value="NATURAL_JUSTICE">Natural Justice (s57)</option><option value="ACKNOWLEDGEMENT">Acknowledgement</option><option value="OTHER">Other</option></select></Field>
              <Field label="Subject" required><input name="subject" required className="input" /></Field>
              <Field label="Received Date" required><input name="receivedAt" type="date" required className="input" /></Field>
              <Field label="Response Due Date"><input name="dueDate" type="date" className="input" /></Field>
              <div className="sm:col-span-2"><Button type="submit" size="sm" loading={corrAct.pending}>Add Correspondence</Button></div>
            </form>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2>Case Tasks & Deadlines</h2>
          <div className="divide-y divide-border text-[13px]">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-1.5">
                <span>{t.title}</span><Badge tone={statusTone(t.status)}>{t.status}</Badge>
              </div>
            ))}
            {deadlines.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-1.5">
                <span>{d.title}</span><Badge tone="danger">{fmtDate(d.dueDate)}</Badge>
              </div>
            ))}
            {tasks.length === 0 && deadlines.length === 0 && <p className="text-muted">No tasks or deadlines linked yet.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
