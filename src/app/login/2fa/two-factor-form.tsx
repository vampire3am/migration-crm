"use client";
import { verify2faAction } from "@/server/actions/auth";
import { useAction } from "@/components/action-form";
import { Button, Card, Field } from "@/components/ui";

export function TwoFactorForm() {
  const { state, formAction, pending } = useAction(verify2faAction);
  return (
    <Card className="p-6">
      <form action={formAction} className="space-y-4">
        <Field label="Verification or recovery code" required>
          <input name="code" type="text" autoComplete="one-time-code" required className="input font-mono tracking-wider" placeholder="123456" />
        </Field>
        <label className="flex items-center gap-2 text-[13px] text-fg">
          <input type="checkbox" name="remember" className="h-4 w-4 rounded border-border" />
          Trust this device for 30 days
        </label>
        {state && !state.ok && <p className="text-[13px] text-danger">{state.error}</p>}
        <Button type="submit" loading={pending} className="w-full">Verify</Button>
      </form>
    </Card>
  );
}
