"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity, Bell, BookOpen, Briefcase, Building2, Calculator, Calendar, CheckSquare, ChevronDown, ChevronLeft,
  ChevronRight, ClipboardCheck, Compass, DollarSign, FileCheck, FileText, FolderOpen, Globe, Handshake,
  HelpCircle, Home, Layers, LayoutDashboard, LogOut, Menu, MessageSquare, Moon, Newspaper, PanelLeftClose,
  PanelLeftOpen, Plus, Receipt, Scale, Search, Settings, Shield, Sparkles, Sun, UserCheck, Users, UsersRound,
  Wallet, X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { logoutAction } from "@/server/actions/auth";
import type { Action, Resource } from "@/lib/permissions";
import { ROLE_LABELS } from "@/lib/permissions";
import type { Role } from "@prisma/client";

type NavItem = { label: string; href: string; icon: React.ComponentType<{ className?: string }>; resource?: Resource };
type NavGroup = { id: string; label: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, resource: "dashboard" },
      { label: "My Workspace", href: "/workspace", icon: Home, resource: "dashboard" },
      { label: "Calendar", href: "/calendar", icon: Calendar, resource: "appointments" },
      { label: "Tasks & Deadlines", href: "/tasks", icon: CheckSquare, resource: "tasks" },
      { label: "Notifications", href: "/notifications", icon: Bell },
    ],
  },
  {
    id: "relationships",
    label: "Relationships",
    items: [
      { label: "Leads", href: "/leads", icon: UserCheck, resource: "leads" },
      { label: "Clients", href: "/clients", icon: Users, resource: "clients" },
      { label: "Family Members", href: "/family", icon: UsersRound, resource: "clients" },
      { label: "Employers", href: "/employers", icon: Building2, resource: "employers" },
      { label: "Referral Partners", href: "/partners", icon: Handshake, resource: "partners" },
    ],
  },
  {
    id: "migration",
    label: "Migration",
    items: [
      { label: "Visa Cases", href: "/cases", icon: Briefcase, resource: "cases" },
      { label: "Visa Subclasses", href: "/subclasses", icon: Compass, resource: "references" },
      { label: "PR Points & Eligibility", href: "/assessments", icon: Calculator, resource: "assessments" },
      { label: "Occupations", href: "/occupations", icon: Layers, resource: "occupations" },
      { label: "Skills Assessments", href: "/skills-assessments", icon: ClipboardCheck, resource: "occupations" },
      { label: "EOI, ROI & Nomination", href: "/eoi", icon: Globe, resource: "eoi" },
      { label: "Sponsorships", href: "/sponsorships", icon: Building2, resource: "employers" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { label: "Documents", href: "/documents", icon: FolderOpen, resource: "documents" },
      { label: "Document Templates", href: "/documents/templates", icon: FileText, resource: "documents" },
      { label: "Appointments", href: "/appointments", icon: Calendar, resource: "appointments" },
      { label: "Communications", href: "/communications", icon: MessageSquare, resource: "communications" },
      { label: "Agreements", href: "/agreements", icon: FileCheck, resource: "agreements" },
      { label: "Workflows", href: "/workflows", icon: Activity, resource: "references" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    items: [
      { label: "Finance Overview", href: "/finance", icon: DollarSign, resource: "finance" },
      { label: "Quotations", href: "/finance/quotations", icon: FileText, resource: "finance" },
      { label: "Invoices", href: "/finance/invoices", icon: Receipt, resource: "finance" },
      { label: "Payments & Client Funds", href: "/finance/payments", icon: Wallet, resource: "finance" },
      { label: "Expenses", href: "/finance/expenses", icon: DollarSign, resource: "finance" },
    ],
  },
  {
    id: "intelligence",
    label: "Intelligence",
    items: [
      { label: "Migration Updates & News", href: "/news", icon: Newspaper, resource: "news" },
      { label: "Knowledge Base", href: "/knowledge", icon: BookOpen, resource: "knowledge" },
      { label: "AI Assistant", href: "/ai", icon: Sparkles, resource: "ai" },
    ],
  },
  {
    id: "management",
    label: "Management",
    items: [
      { label: "Reports & Analytics", href: "/reports", icon: Activity, resource: "reports" },
      { label: "Staff & Branches", href: "/staff", icon: Users, resource: "staff" },
      { label: "Audit Logs", href: "/audit", icon: Shield, resource: "audit" },
      { label: "Compliance", href: "/compliance", icon: Scale, resource: "compliance" },
      { label: "Settings", href: "/settings", icon: Settings, resource: "settings" },
    ],
  },
];

export type ShellProps = {
  agencyName: string;
  primaryColor: string;
  userName: string;
  userEmail: string;
  userRole: Role;
  unreadNotifications: number;
  perms: Partial<Record<Resource, Action[]>>;
  children: React.ReactNode;
};

export function AppShell({ agencyName, primaryColor, userName, userEmail, userRole, unreadNotifications, perms, children }: ShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({
    workspace: true,
    relationships: true,
    migration: true,
    operations: false,
    finance: false,
    intelligence: false,
    management: false,
  });
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<{ type: string; id: string; title: string; subtitle?: string; href: string }[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);

  // Auto-open the group containing the active route
  React.useEffect(() => {
    for (const g of GROUPS) {
      if (g.items.some((i) => pathname === i.href || pathname.startsWith(i.href + "/"))) {
        setOpenGroups((prev) => (prev[g.id] ? prev : { ...prev, [g.id]: true }));
      }
    }
    setMobileOpen(false);
  }, [pathname]);

  // Ctrl/Cmd+K shortcut
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setQuickOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!searchOpen || query.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.items || []);
        }
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query, searchOpen]);

  const canView = (r?: Resource) => !r || !!perms[r]?.includes("view");
  const visibleGroups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => canView(i.resource)) })).filter((g) => g.items.length > 0);

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-border px-3">
        <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[13px] font-bold text-white"
            style={{ backgroundColor: primaryColor || "#2563EB" }}
          >
            {agencyName.slice(0, 1).toUpperCase()}
          </div>
          {!collapsed && <span className="truncate text-[14px] font-semibold text-fg">{agencyName}</span>}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg lg:inline-flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-2" aria-label="Main navigation">
        {visibleGroups.map((g) => {
          const isOpen = collapsed || openGroups[g.id];
          return (
            <div key={g.id}>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => setOpenGroups((p) => ({ ...p, [g.id]: !p[g.id] }))}
                  className="flex w-full items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted hover:text-fg"
                >
                  <span>{g.label}</span>
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
              )}
              {isOpen && (
                <div className="mt-0.5 space-y-0.5">
                  {g.items.map((item) => {
                    const active = pathname === item.href || (item.href !== "/finance" && item.href !== "/documents" && pathname.startsWith(item.href + "/"));
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                          active ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface-2 hover:text-fg",
                          collapsed && "justify-center px-2",
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="border-t border-border p-3 text-[11px] text-muted">
          <Link href="/settings/security" className="flex items-center gap-1.5 hover:text-fg">
            <HelpCircle className="h-3.5 w-3.5" /> Security & 2FA
          </Link>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg text-fg">
      {/* Desktop sidebar */}
      <aside className={cn("hidden shrink-0 border-r border-border bg-sidebar transition-[width] duration-150 lg:block", collapsed ? "w-16" : "w-60")}>
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 border-r border-border bg-sidebar">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-2 top-3 rounded-md p-1 text-muted hover:bg-surface-2"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-muted hover:bg-surface-2 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8 w-56 items-center justify-between rounded-md border border-border bg-bg px-2.5 text-[13px] text-muted hover:border-primary/50 sm:w-72"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                <span>Search records...</span>
              </span>
              <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-mono sm:inline">Ctrl+K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick create */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2.5 text-[12px] font-medium text-white hover:bg-primary-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Quick Create</span>
              </button>
              {quickOpen && (
                <div className="absolute right-0 mt-1.5 w-48 rounded-lg border border-border bg-surface p-1 shadow-lg">
                  {canView("leads") && <Link href="/leads?new=1" onClick={() => setQuickOpen(false)} className="block rounded-md px-3 py-1.5 text-[13px] hover:bg-surface-2">New Lead</Link>}
                  {canView("clients") && <Link href="/clients?new=1" onClick={() => setQuickOpen(false)} className="block rounded-md px-3 py-1.5 text-[13px] hover:bg-surface-2">New Client</Link>}
                  {canView("cases") && <Link href="/cases?new=1" onClick={() => setQuickOpen(false)} className="block rounded-md px-3 py-1.5 text-[13px] hover:bg-surface-2">New Visa Case</Link>}
                  {canView("tasks") && <Link href="/tasks?new=1" onClick={() => setQuickOpen(false)} className="block rounded-md px-3 py-1.5 text-[13px] hover:bg-surface-2">New Task</Link>}
                  {canView("appointments") && <Link href="/appointments?new=1" onClick={() => setQuickOpen(false)} className="block rounded-md px-3 py-1.5 text-[13px] hover:bg-surface-2">Book Appointment</Link>}
                  {canView("finance") && <Link href="/finance/invoices?new=1" onClick={() => setQuickOpen(false)} className="block rounded-md px-3 py-1.5 text-[13px] hover:bg-surface-2">New Invoice</Link>}
                </div>
              )}
            </div>

            <Link
              href="/notifications"
              className="relative rounded-md p-2 text-muted hover:bg-surface-2 hover:text-fg"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="rounded-md p-2 text-muted hover:bg-surface-2 hover:text-fg"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-md border border-border bg-surface px-2 py-1 hover:bg-surface-2"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary">
                  {initials(userName)}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block text-[12px] font-medium leading-tight text-fg">{userName}</span>
                  <span className="block text-[10px] leading-tight text-muted">{ROLE_LABELS[userRole]}</span>
                </span>
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-border bg-surface p-1.5 shadow-lg">
                  <div className="border-b border-border px-2.5 py-2">
                    <p className="text-[13px] font-medium text-fg">{userName}</p>
                    <p className="truncate text-[12px] text-muted">{userEmail}</p>
                  </div>
                  <Link href="/settings/security" onClick={() => setUserMenuOpen(false)} className="mt-1 block rounded-md px-2.5 py-1.5 text-[13px] hover:bg-surface-2">
                    Account & Security (2FA)
                  </Link>
                  <form action={logoutAction}>
                    <button type="submit" className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-danger hover:bg-surface-2">
                      <LogOut className="h-3.5 w-3.5" /> Sign out
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">{children}</main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-20 p-4" onClick={() => setSearchOpen(false)}>
          <div className="w-full max-w-xl rounded-xl border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
              <Search className="h-4 w-4 text-muted" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search clients, leads, cases, employers, invoices, tasks..."
                className="w-full bg-transparent text-[14px] text-fg placeholder:text-muted focus:outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="rounded p-1 text-muted hover:bg-surface-2">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="px-3 py-6 text-center text-[13px] text-muted">Type at least 2 characters to search across your agency.</p>
              ) : searching ? (
                <p className="px-3 py-6 text-center text-[13px] text-muted">Searching...</p>
              ) : results.length === 0 ? (
                <p className="px-3 py-6 text-center text-[13px] text-muted">No matching records found.</p>
              ) : (
                <div className="space-y-0.5">
                  {results.map((r) => (
                    <button
                      key={`${r.type}-${r.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        router.push(r.href);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-surface-2"
                    >
                      <div>
                        <p className="text-[13px] font-medium text-fg">{r.title}</p>
                        {r.subtitle && <p className="text-[12px] text-muted">{r.subtitle}</p>}
                      </div>
                      <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] text-muted">{r.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
