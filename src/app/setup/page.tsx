import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { SetupForm } from "./setup-form";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if ((await db.user.count()) > 0) redirect("/login");
  const needsToken = !!process.env.SETUP_TOKEN;
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-white font-semibold">M</div>
          <h1 className="text-[20px] font-semibold text-fg">Initial Agency Setup</h1>
          <p className="mt-1 text-[13px] text-muted">Create your migration agency and first administrator account.</p>
        </div>
        <SetupForm needsToken={needsToken} />
      </div>
    </div>
  );
}
