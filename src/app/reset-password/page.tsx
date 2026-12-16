"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { resetPasswordAction } from "@/server/actions/auth";
import { useAction } from "@/components/action-form";
import { Button, Card, Field } from "@/components/ui";

function ResetForm() {
  const sp = useSearchParams();
  const token = sp.get("token") || "";
  const { state, formAction, pending, errors } = useAction(resetPasswordAction);
  return (
    <Card className="p-6">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <Field label="New Password" error={errors?.password} hint="Minimum 12 characters with upper, lower, and a number." required>
          <input name="password" type="password" required minLength={12} className="input" />
        </Field>
        <Field label="Confirm Password" error={errors?.confirm} required>
          <input name="confirm" type="password" required minLength={12} className="input" />
        </Field>
        {state && !state.ok && <p className="text-[13px] text-danger">{state.error}</p>}
        <Button type="submit" loading={pending} className="w-full">Update password</Button>
        <div className="text-center text-[13px]">
          <Link href="/login" className="link">Back to sign in</Link>
        </div>
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-[20px] font-semibold text-fg">Set new password</h1>
        </div>
        <Suspense><ResetForm /></Suspense>
      </div>
    </div>
  );
}
