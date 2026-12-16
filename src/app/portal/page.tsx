import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { clientInfo, requireClient } from "@/server/auth";
import { audit } from "@/server/audit";
import { PortalClient } from "./portal-client";

export default async function PortalPage() {
  const ctx = await requireClient();
  const clientId = ctx.clientId;

  const [client, cases, docs, invoices, agreements, messages, appointments] = await Promise.all([
    db.client.findFirstOrThrow({
      where: { id: clientId, agencyId: ctx.agencyId },
      select: { id: true, number: true, firstName: true, lastName: true, email: true, phone: true, currentVisa: true, visaExpiry: true, assignedAgentId: true },
    }),
    db.visaCase.findMany({
      where: { agencyId: ctx.agencyId, clientId, archivedAt: null },
      select: { id: true, number: true, subclassCode: true, stage: true, outcome: true, lodgedAt: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.document.findMany({
      where: { agencyId: ctx.agencyId, clientId, visibleToClient: true, archivedAt: null },
      include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } },
      orderBy: { createdAt: "asc" },
    }),
    db.invoice.findMany({
      where: { agencyId: ctx.agencyId, clientId, NOT: { status: "VOID" } },
      orderBy: { issueDate: "desc" },
    }),
    db.agreement.findMany({
      where: { agencyId: ctx.agencyId, clientId },
      orderBy: { createdAt: "desc" },
    }),
    db.message.findMany({
      where: { agencyId: ctx.agencyId, threadKey: `CLIENT:${clientId}` },
      orderBy: { createdAt: "asc" },
    }),
    db.appointment.findMany({
      where: { agencyId: ctx.agencyId, clientId },
      orderBy: { startAt: "desc" },
    }),
  ]);

  const agent = client.assignedAgentId
    ? await db.user.findUnique({ where: { id: client.assignedAgentId }, select: { name: true, email: true, marn: true } })
    : null;

  async function acceptAgreement(fd: FormData) {
    "use server";
    const c = await requireClient();
    const id = String(fd.get("agreementId"));
    const acceptedName = String(fd.get("acceptedName") || "").trim();
    const agreed = fd.get("consent") === "on";
    if (!acceptedName || !agreed) return;
    const { ip } = await clientInfo();
    await db.agreement.updateMany({
      where: { id, agencyId: c.agencyId, clientId: c.clientId, status: "SENT" },
      data: { status: "ACCEPTED", acceptedAt: new Date(), acceptedName, acceptedIp: ip, consents: { termsAccepted: true } },
    });
    await audit(c, "ACCEPT_AGREEMENT", "Agreement", id, `Accepted by ${acceptedName}`);
    revalidatePath("/portal");
  }

  async function sendMessage(fd: FormData) {
    "use server";
    const c = await requireClient();
    const body = String(fd.get("body") || "").trim();
    if (!body) return;
    await db.message.create({ data: { agencyId: c.agencyId, clientId: c.clientId, threadKey: `CLIENT:${c.clientId}`, senderId: c.user.id, body } });
    revalidatePath("/portal");
  }

  async function updateProfile(fd: FormData) {
    "use server";
    const c = await requireClient();
    await db.client.updateMany({
      where: { id: c.clientId, agencyId: c.agencyId },
      data: { phone: String(fd.get("phone") || "") || null },
    });
    revalidatePath("/portal");
  }

  return (
    <PortalClient
      client={client}
      agent={agent}
      cases={cases}
      docs={docs}
      invoices={invoices}
      agreements={agreements}
      messages={messages}
      appointments={appointments}
      currentUserId={ctx.user.id}
      acceptAgreementAction={acceptAgreement}
      sendMessageAction={sendMessage}
      updateProfileAction={updateProfile}
    />
  );
}
