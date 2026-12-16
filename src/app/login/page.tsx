import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ setup?: string; reset?: string }> }) {
  if ((await db.user.count()) === 0) redirect("/setup");
  const sp = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-white font-semibold">M</div>
          <h1 className="text-[20px] font-semibold text-fg">Sign in to Migration CRM</h1>
          <p className="mt-1 text-[13px] text-muted">Australian Migration & Visa Management</p>
        </div>
        {sp.setup && (
          <div className="mb-4 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[13px] text-success">
            Agency and administrator account created. Sign in below.
          </div>
        )}
        {sp.reset && (
          <div className="mb-4 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[13px] text-success">
            Password updated. Sign in with your new password.
          </div>
        )}
        <LoginForm />
      </div>
    </div>
  );
}
