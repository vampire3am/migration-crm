import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { AppShell } from "@/components/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireStaff();
  const [agency, unreadNotifications] = await Promise.all([
    db.agency.findUnique({ where: { id: ctx.agencyId }, select: { name: true, primaryColor: true } }),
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
