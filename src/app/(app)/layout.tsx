import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { AppShell } from "@/components/app-shell";

const getAgencyHeader = unstable_cache(
  async (agencyId: string) =>
    db.agency.findUnique({ where: { id: agencyId }, select: { name: true, primaryColor: true } }),
  ["agency-header"],
  { revalidate: 300, tags: ["agency-header"] },
);

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireStaff();
  const [agency, unreadNotifications] = await Promise.all([
    getAgencyHeader(ctx.agencyId),
    db.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
  ]);

  return (
    <AppShell
      agencyName={agency?.name || "Migration CRM"}
      primaryColor={agency?.primaryColor || "#2563EB"}
      userName={ctx.user.name}
      userEmail={ctx.user.email}
      userRole={ctx.role}
      unreadNotifications={unreadNotifications}
      perms={ctx.perms}
    >
      {children}
    </AppShell>
  );
}
