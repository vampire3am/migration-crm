"use client";
import Link from "next/link";
import { loginAction } from "@/server/actions/auth";
import { useAction } from "@/components/action-form";
import { Button, Card, Field } from "@/components/ui";

export function LoginForm() {
  const { state, formAction, pending, errors } = useAction(loginAction);
  return (
    <Card className="p-6">
      <form action={formAction} className="space-y-4">
        <Field label="Email address" error={errors?.email} required>
          <input name="email" type="email" autoComplete="email" required className="input" placeholder="you@agency.com.au" />
        </Field>
        <Field label="Password" error={errors?.password} required>
          <input name="password" type="password" autoComplete="current-password" required className="input" />
        </Field>
        {state && !state.ok && <p className="text-[13px] text-danger">{state.error}</p>}
        <Button type="submit" loading={pending} className="w-full">Sign in</Button>
        <div className="text-center text-[13px]">
          <Link href="/forgot-password" className="link">Forgot password?</Link>
        </div>
      </form>
    </Card>
  );
}
