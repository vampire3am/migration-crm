import { db } from "@/lib/db";
import { getSession } from "@/server/auth";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { SecurityClient } from "./security-client";

export default async function SecuritySettingsPage() {
  const s = await getSession();
  if (!s || s.twoFactorPending) redirect("/login");
  const sessions = await db.session.findMany({
    where: { userId: s.user.id },
    orderBy: { lastSeenAt: "desc" },
  });

  return (
    <div>
      <PageHeader title="Account & Security" subtitle="Two-factor authentication (TOTP), password, and active sessions" />
      <SecurityClient
        totpEnabled={!!s.user.totpEnabledAt}
        sessions={sessions.map((x) => ({ id: x.id, ip: x.ip, userAgent: x.userAgent, lastSeenAt: x.lastSeenAt, current: x.id === s.id }))}
      />
    </div>
  );
}
