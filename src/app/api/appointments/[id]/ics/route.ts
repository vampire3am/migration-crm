import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCtx } from "@/server/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const a = await db.appointment.findFirst({ where: { id, agencyId: ctx.agencyId } });
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ctx.role === "CLIENT" && a.clientId !== ctx.user.clientId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const fmtIcs = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Migration CRM//EN",
    "BEGIN:VEVENT",
    `UID:${a.id}@migration-crm`,
    `DTSTAMP:${fmtIcs(new Date())}`,
    `DTSTART:${fmtIcs(a.startAt)}`,
    `DTEND:${fmtIcs(a.endAt)}`,
    `SUMMARY:${esc(a.title)}`,
    a.location ? `LOCATION:${esc(a.location)}` : "",
    a.notes ? `DESCRIPTION:${esc(a.notes)}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="appointment-${a.id}.ics"`,
    },
  });
}
