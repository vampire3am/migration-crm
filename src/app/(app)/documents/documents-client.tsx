"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, Download, Eye, FileText, ScanText, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { createDocumentRequestAction, rejectDocumentAction, runOcrAction, verifyDocumentAction } from "@/server/actions/documents";
import { runAction, useAction } from "@/components/action-form";
import { Badge, Button, Card, EmptyState, Field, Modal } from "@/components/ui";
import { fmtDate, statusTone } from "@/lib/utils";

type DocRow = {
  id: string; name: string; category: string; status: string; required: boolean; expiryDate: Date | null;
  ocrText: string | null; rejectionReason: string | null; clientId: string | null; caseId: string | null;
  versions: { id: string; versionNo: number; originalName: string; mimeType: string; size: number }[];
};

export function DocumentsClient({ docs, clients, cases, defaultClientId, defaultCaseId, canCreate, canApprove }: {
  docs: DocRow[];
  clients: { id: string; number: string; firstName: string; lastName: string }[];
  cases: { id: string; number: string; subclassCode: string }[];
  defaultClientId: string; defaultCaseId: string; canCreate: boolean; canApprove: boolean;
}) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [requestOpen, setRequestOpen] = React.useState(false);
  const [previewDoc, setPreviewDoc] = React.useState<DocRow | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [targetDocId, setTargetDocId] = React.useState("");

  const reqAct = useAction(createDocumentRequestAction, { onSuccess: () => { setRequestOpen(false); router.refresh(); } });
  const clientMap = React.useMemo(() => Object.fromEntries(clients.map((c) => [c.id, `${c.firstName} ${c.lastName}`])), [clients]);

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUploading(true);
    try {
      const fd = new FormData(e.currentTarget);
      const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      toast.success("Document uploaded.");
      setUploadOpen(false);
      setTargetDocId("");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {canCreate && (
          <>
            <Button variant="outline" onClick={() => setRequestOpen(true)}>Request Document</Button>
            <Button onClick={() => { setTargetDocId(""); setUploadOpen(true); }}><Upload className="h-4 w-4" /> Upload File</Button>
          </>
        )}
      </div>

      {docs.length === 0 ? (
        <EmptyState icon={FileText} title="No documents" body="Upload a file or generate a document checklist from a visa case." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="border-b border-border bg-surface-2/60">
              <tr>
                <th className="th">Document</th>
                <th className="th">Client</th>
                <th className="th">Category</th>
                <th className="th">Status</th>
                <th className="th">Expiry</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {docs.map((d) => {
                const latest = d.versions[0];
                return (
                  <tr key={d.id} className="hover:bg-surface-2/40">
                    <td className="td">
                      <p className="font-medium text-fg">{d.name}</p>
                      {latest && <p className="text-[11px] text-muted">v{latest.versionNo} · {latest.originalName}</p>}
                      {d.rejectionReason && <p className="text-[11px] text-danger">Rejected: {d.rejectionReason}</p>}
                    </td>
                    <td className="td text-muted">{d.clientId ? clientMap[d.clientId] || "—" : "—"}</td>
                    <td className="td text-muted">{d.category}</td>
                    <td className="td"><Badge tone={statusTone(d.status)}>{d.status}</Badge></td>
                    <td className="td text-muted">{fmtDate(d.expiryDate)}</td>
                    <td className="td text-right">
                      <div className="flex justify-end gap-1">
                        {latest && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => setPreviewDoc(d)} title="Preview"><Eye className="h-3.5 w-3.5" /></Button>
                            <a href={`/api/documents/${d.id}/download`} className="inline-flex h-8 items-center rounded-md px-2 text-muted hover:bg-surface-2 hover:text-fg" title="Download">
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            {latest.mimeType.startsWith("image/") && (
                              <Button variant="ghost" size="sm" title="Run OCR" onClick={async () => { await runAction(() => runOcrAction(d.id), "OCR extracted."); router.refresh(); }}>
                                <ScanText className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                        {canCreate && (
                          <Button variant="ghost" size="sm" onClick={() => { setTargetDocId(d.id); setUploadOpen(true); }}>Upload</Button>
                        )}
                        {canApprove && latest && d.status !== "VERIFIED" && (
                          <>
                            <Button variant="ghost" size="sm" className="text-success" onClick={async () => { await runAction(() => verifyDocumentAction(d.id)); router.refresh(); }} title="Verify">
                              <CheckCircle className="h-3.5 w-3.5" />
                            </Button>
                            <Button variant="ghost" size="sm" className="text-danger" onClick={async () => {
                              const reason = window.prompt("Rejection reason:") || "Unclear copy";
                              await runAction(() => rejectDocumentAction(d.id, reason));
                              router.refresh();
                            }} title="Reject">
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={uploadOpen} onOpenChange={setUploadOpen} title={targetDocId ? "Upload New Version" : "Upload Document"}>
        <form onSubmit={handleUpload} className="space-y-3">
          {targetDocId && <input type="hidden" name="documentId" value={targetDocId} />}
          {!targetDocId && (
            <>
              <Field label="Document Name" required><input name="name" required className="input" placeholder="e.g. Passport Biodata" /></Field>
              <Field label="Category"><input name="category" defaultValue="Identity" className="input" /></Field>
              <Field label="Client">
                <select name="clientId" defaultValue={defaultClientId} className="input">
                  <option value="">Optional...</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.number})</option>)}
                </select>
              </Field>
              <Field label="Visa Case">
                <select name="caseId" defaultValue={defaultCaseId} className="input">
                  <option value="">Optional...</option>
                  {cases.map((c) => <option key={c.id} value={c.id}>{c.number} (Subclass {c.subclassCode})</option>)}
                </select>
              </Field>
            </>
          )}
          <Field label="File (PDF, PNG, JPG, WEBP, DOCX)" required>
            <input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.csv" className="input !h-auto py-1.5" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" loading={uploading}>Upload</Button>
          </div>
        </form>
      </Modal>

      <Modal open={requestOpen} onOpenChange={setRequestOpen} title="Request Document">
        <form action={reqAct.formAction} className="space-y-3">
          <Field label="Document Name" required><input name="name" required className="input" /></Field>
          <Field label="Category"><input name="category" defaultValue="General" className="input" /></Field>
          <Field label="Client">
            <select name="clientId" defaultValue={defaultClientId} className="input">
              <option value="">Optional...</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
            </select>
          </Field>
          <Field label="Visa Case">
            <select name="caseId" defaultValue={defaultCaseId} className="input">
              <option value="">Optional...</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.number}</option>)}
            </select>
          </Field>
          <Field label="Expiry Date (if applicable)"><input name="expiryDate" type="date" className="input" /></Field>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="required" defaultChecked /> Required for lodgement</label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRequestOpen(false)}>Cancel</Button>
            <Button type="submit" loading={reqAct.pending}>Create Request</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!previewDoc} onOpenChange={(v) => !v && setPreviewDoc(null)} title={previewDoc?.name || "Preview"} wide>
        {previewDoc?.versions[0] && (
          <div className="space-y-3">
            {previewDoc.versions[0].mimeType === "application/pdf" ? (
              <iframe src={`/api/documents/${previewDoc.id}/download?inline=1`} className="h-[65vh] w-full rounded border border-border" />
            ) : previewDoc.versions[0].mimeType.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/documents/${previewDoc.id}/download?inline=1`} alt={previewDoc.name} className="max-h-[65vh] mx-auto rounded border border-border" />
            ) : (
              <p className="text-[13px] text-muted">Preview not supported for this file type. Use Download.</p>
            )}
            {previewDoc.ocrText && (
              <div className="rounded border border-border bg-surface-2 p-3 text-[12px]">
                <p className="font-semibold mb-1">Extracted OCR Text:</p>
                <pre className="whitespace-pre-wrap font-sans">{previewDoc.ocrText}</pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
