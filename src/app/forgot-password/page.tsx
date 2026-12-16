"use client";
import Link from "next/link";
import { requestResetAction } from "@/server/actions/auth";
import { useAction } from "@/components/action-form";
import { Button, Card, Field } from "@/components/ui";

export default function ForgotPasswordPage() {
  const { state, formAction, pending } = useAction(requestResetAction);
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-[20px] font-semibold text-fg">Reset password</h1>
          <p className="mt-1 text-[13px] text-muted">Enter your email address to receive a password reset link.</p>
        </div>
        <Card className="p-6">
          <form action={formAction} className="space-y-4">
            <Field label="Email address" required>
              <input name="email" type="email" required className="input" />
            </Field>
            {state?.ok && <p className="text-[13px] text-success">{String(state.data)}</p>}
            {state && !state.ok && <p className="text-[13px] text-danger">{state.error}</p>}
            <Button type="submit" loading={pending} className="w-full">Send reset link</Button>
            <div className="text-center text-[13px]">
              <Link href="/login" className="link">Back to sign in</Link>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
