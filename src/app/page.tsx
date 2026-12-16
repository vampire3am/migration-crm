import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/server/auth";

export default async function HomePage() {
  const userCount = await db.user.count();
  if (userCount === 0) redirect("/setup");
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.twoFactorPending) redirect("/login/2fa");
  redirect(s.user.role === "CLIENT" ? "/portal" : "/dashboard");
}
