import Link from "next/link";
import { db } from "@/lib/db";
import { requireClient } from "@/server/auth";
import { logoutAction } from "@/server/actions/auth";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireClient();
  const agency = await db.agency.findUnique({ where: { id: ctx.agencyId }, select: { name: true, primaryColor: true } });

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="sticky top-0 z-20 border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/portal" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md text-[13px] font-bold text-white" style={{ backgroundColor: agency?.primaryColor || "#2563EB" }}>
              {(agency?.name || "M").slice(0, 1).toUpperCase()}
            </span>
            <span className="font-semibold text-fg">{agency?.name || "Client Portal"}</span>
          </Link>
          <div className="flex items-center gap-4 text-[13px]">
            <span className="text-muted hidden sm:inline">{ctx.user.name}</span>
            <form action={logoutAction}>
              <button type="submit" className="rounded-md border border-border px-2.5 py-1 text-[12px] hover:bg-surface-2">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
