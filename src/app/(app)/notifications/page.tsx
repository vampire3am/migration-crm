import { revalidatePath } from "next/cache";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/server/auth";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";

export default async function NotificationsPage() {
  const ctx = await requireStaff();
  const notifications = await db.notification.findMany({
    where: { userId: ctx.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  async function markAllRead() {
    "use server";
    const c = await requireStaff();
    await db.notification.updateMany({ where: { userId: c.user.id, readAt: null }, data: { readAt: new Date() } });
    revalidatePath("/notifications");
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="System alerts, deadline reminders, and security notices"
        actions={
          <form action={markAllRead}>
            <button type="submit" className="h-9 rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">
              Mark all read
            </button>
          </form>
        }
      />
      {notifications.length === 0 ? (
        <EmptyState title="No notifications" body="Reminders, assignments, and security alerts will appear here." />
      ) : (
        <Card className="divide-y divide-border">
          {notifications.map((n) => (
            <div key={n.id} className={`flex items-start justify-between gap-4 p-3.5 text-[13px] ${n.readAt ? "opacity-70" : "bg-primary/[0.02]"}`}>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium text-fg">{n.title}</p>
                  {!n.readAt && <Badge tone="primary">Unread</Badge>}
                </div>
                {n.body && <p className="mt-0.5 text-muted">{n.body}</p>}
                {n.link && <Link href={n.link} className="link mt-1 inline-block text-[12px]">Open →</Link>}
              </div>
              <span className="shrink-0 text-[11px] text-muted">{fmtDateTime(n.createdAt, ctx.user.timezone)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
