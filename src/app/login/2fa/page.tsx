import { redirect } from "next/navigation";
import { getSession } from "@/server/auth";
import { TwoFactorForm } from "./two-factor-form";

export default async function TwoFactorPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.twoFactorPending) redirect(s.user.role === "CLIENT" ? "/portal" : "/dashboard");
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-[20px] font-semibold text-fg">Two-factor verification</h1>
          <p className="mt-1 text-[13px] text-muted">Enter the 6-digit code from your authenticator app or a recovery code.</p>
        </div>
        <TwoFactorForm />
      </div>
    </div>
  );
}
