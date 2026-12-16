"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { begin2faAction, changePasswordAction, confirm2faAction, disable2faAction, revokeSessionAction } from "@/server/actions/auth";
import { runAction, useAction } from "@/components/action-form";
import { Badge, Button, Card, Field } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";

export function SecurityClient({ totpEnabled, sessions }: {
  totpEnabled: boolean;
  sessions: { id: string; ip: string | null; userAgent: string | null; lastSeenAt: Date; current: boolean }[];
}) {
  const router = useRouter();
  const [qr, setQr] = React.useState<{ secret: string; qr: string } | null>(null);
  const [codes, setCodes] = React.useState<string[] | null>(null);
  const pwAct = useAction(changePasswordAction);
  const confirmAct = useAction(confirm2faAction, {
    onSuccess: (d) => {
      if (d?.codes) setCodes(d.codes);
      setQr(null);
      router.refresh();
    },
  });
  const disableAct = useAction(disable2faAction, { onSuccess: () => router.refresh() });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2>Two-Factor Authentication (TOTP)</h2>
          <Badge tone={totpEnabled ? "success" : "warning"}>{totpEnabled ? "Enabled" : "Not Enabled"}</Badge>
        </div>

        {!totpEnabled && !qr && (
          <Button onClick={async () => {
            const res = await runAction(() => begin2faAction());
            if (res.ok && res.data) setQr(res.data);
          }}>
            Set up Authenticator App
          </Button>
        )}

        {qr && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.qr} alt="2FA QR Code" className="h-40 w-40 rounded border border-border bg-white p-1" />
            <p className="text-[12px] text-muted">Manual secret: <code className="font-mono text-fg">{qr.secret}</code></p>
            <form action={confirmAct.formAction} className="flex gap-2">
              <input name="code" required placeholder="6-digit code" className="input !w-40 font-mono" />
              <Button type="submit" loading={confirmAct.pending}>Verify & Enable</Button>
            </form>
          </div>
        )}

        {codes && (
          <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-[12px]">
            <p className="font-semibold mb-1">Save these one-time recovery codes in a safe place:</p>
            <div className="grid grid-cols-2 gap-1 font-mono">{codes.map((c) => <span key={c}>{c}</span>)}</div>
          </div>
        )}

        {totpEnabled && (
          <form action={disableAct.formAction} className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
            <Field label="Current Password to Disable 2FA" required><input name="password" type="password" required className="input" /></Field>
            <Button type="submit" variant="danger" size="sm" loading={disableAct.pending}>Disable 2FA</Button>
          </form>
        )}
      </Card>

      <Card className="p-4 space-y-4">
        <h2>Change Password</h2>
        <form action={pwAct.formAction} className="space-y-3">
          <Field label="Current Password" error={pwAct.errors?.current} required><input name="current" type="password" required className="input" /></Field>
          <Field label="New Password" error={pwAct.errors?.password} required><input name="password" type="password" required minLength={12} className="input" /></Field>
          <Button type="submit" loading={pwAct.pending}>Update Password</Button>
        </form>
      </Card>

      <Card className="p-4 lg:col-span-2">
        <h2 className="mb-3">Active Sessions ({sessions.length})</h2>
        <div className="divide-y divide-border text-[13px]">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between py-2">
              <div>
                <p className="font-medium">{s.ip || "local"} {s.current && <Badge tone="primary">Current</Badge>}</p>
                <p className="text-[12px] text-muted truncate max-w-lg">{s.userAgent || "Browser"} · Last seen {fmtDateTime(s.lastSeenAt)}</p>
              </div>
              {!s.current && (
                <Button variant="outline" size="sm" onClick={async () => { await runAction(() => revokeSessionAction(s.id)); router.refresh(); }}>
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
