import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { can, getCtx, scopeWhere } from "@/server/auth";

export async function GET(req: NextRequest) {
  const ctx = await getCtx();
  if (!ctx || ctx.role === "CLIENT") return NextResponse.json({ items: [] }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ items: [] });

  const items: { type: string; id: string; title: string; subtitle?: string; href: string }[] = [];

  const [clients, leads, cases, employers, invoices, tasks, occupations, articles] = await Promise.all([
    can(ctx, "clients")
      ? db.client.findMany({
          where: { ...scopeWhere(ctx, "client"), archivedAt: null, OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { number: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] },
          take: 5,
        })
      : [],
    can(ctx, "leads")
      ? db.lead.findMany({
          where: { ...scopeWhere(ctx, "lead"), archivedAt: null, OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { number: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] },
          take: 5,
        })
      : [],
    can(ctx, "cases")
      ? db.visaCase.findMany({
          where: { ...scopeWhere(ctx, "case"), archivedAt: null, OR: [{ number: { contains: q, mode: "insensitive" } }, { subclassCode: { contains: q, mode: "insensitive" } }, { trn: { contains: q, mode: "insensitive" } }] },
          include: { client: { select: { firstName: true, lastName: true } } },
          take: 5,
        })
      : [],
    can(ctx, "employers")
      ? db.employer.findMany({
          where: { agencyId: ctx.agencyId, archivedAt: null, OR: [{ name: { contains: q, mode: "insensitive" } }, { abn: { contains: q, mode: "insensitive" } }] },
          take: 4,
        })
      : [],
    can(ctx, "finance")
      ? db.invoice.findMany({
          where: { agencyId: ctx.agencyId, number: { contains: q, mode: "insensitive" } },
          take: 4,
        })
      : [],
    can(ctx, "tasks")
      ? db.task.findMany({
          where: { agencyId: ctx.agencyId, title: { contains: q, mode: "insensitive" } },
          take: 4,
        })
      : [],
    can(ctx, "occupations")
      ? db.occupation.findMany({
          where: { agencyId: ctx.agencyId, OR: [{ code: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }] },
          take: 4,
        })
      : [],
    can(ctx, "knowledge")
      ? db.knowledgeArticle.findMany({
          where: { agencyId: ctx.agencyId, title: { contains: q, mode: "insensitive" } },
          take: 4,
        })
      : [],
  ]);

  for (const c of clients) items.push({ type: "Client", id: c.id, title: `${c.firstName} ${c.lastName}`, subtitle: c.number, href: `/clients/${c.id}` });
  for (const l of leads) items.push({ type: "Lead", id: l.id, title: `${l.firstName} ${l.lastName || ""}`.trim(), subtitle: `${l.number} · ${l.stage}`, href: `/leads?q=${encodeURIComponent(l.number)}` });
  for (const c of cases) items.push({ type: "Case", id: c.id, title: `${c.number} · Subclass ${c.subclassCode}`, subtitle: `${c.client.firstName} ${c.client.lastName} · ${c.stage}`, href: `/cases/${c.id}` });
  for (const e of employers) items.push({ type: "Employer", id: e.id, title: e.name, subtitle: e.abn || undefined, href: `/employers?q=${encodeURIComponent(e.name)}` });
  for (const i of invoices) items.push({ type: "Invoice", id: i.id, title: i.number, subtitle: i.status, href: `/finance/invoices/${i.id}` });
  for (const t of tasks) items.push({ type: "Task", id: t.id, title: t.title, subtitle: t.status, href: `/tasks` });
  for (const o of occupations) items.push({ type: "Occupation", id: o.id, title: `${o.code} – ${o.title}`, subtitle: o.authorityCode || undefined, href: `/occupations?q=${encodeURIComponent(o.code)}` });
  for (const a of articles) items.push({ type: "Knowledge", id: a.id, title: a.title, subtitle: a.category, href: `/knowledge` });

  return NextResponse.json({ items });
}
