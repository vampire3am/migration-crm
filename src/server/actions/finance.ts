"use server";
import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { AppError, type ActionResult, safe } from "@/lib/errors";
import { requireStaff } from "@/server/auth";
import { audit, nextNumber } from "@/server/audit";

export async function createInvoiceAction(_: unknown, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return safe(async () => {
    const ctx = await requireStaff("finance", "create");
    const clientId = String(fd.get("clientId") || "");
    const caseId = String(fd.get("caseId") || "") || null;
    const currency = String(fd.get("currency") || "AUD");
    const dueDateStr = String(fd.get("dueDate") || "");
    const discount = new Decimal(String(fd.get("discount") || "0") || "0");
    const itemsRaw = JSON.parse(String(fd.get("itemsJson") || "[]")) as {
      description: string; category: string; quantity: string | number; unitPrice: string | number; taxRate: string | number;
    }[];
    if (!clientId || !itemsRaw.length) throw new AppError("Select a client and add at least one line item.");

    const agency = await db.agency.findUniqueOrThrow({ where: { id: ctx.agencyId } });

    let subtotal = new Decimal(0);
    let taxTotal = new Decimal(0);
    const items = itemsRaw.map((it, position) => {
      const qty = new Decimal(it.quantity || 1);
      const price = new Decimal(it.unitPrice || 0);
      const rate = new Decimal(it.taxRate || 0);
      const lineSub = qty.mul(price).toDecimalPlaces(2);
      const lineTax = lineSub.mul(rate).div(100).toDecimalPlaces(2);
      subtotal = subtotal.plus(lineSub);
      taxTotal = taxTotal.plus(lineTax);
      return {
        description: it.description,
        category: it.category || "PROFESSIONAL",
        quantity: qty.toFixed(2),
        unitPrice: price.toFixed(2),
        taxRate: rate.toFixed(2),
        amount: lineSub.plus(lineTax).toFixed(2),
        position,
      };
    });

    const total = Decimal.max(0, subtotal.plus(taxTotal).minus(discount)).toDecimalPlaces(2);
    const today = new Date();
    const issueDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const dueDate = dueDateStr ? new Date(`${dueDateStr}T00:00:00.000Z`) : new Date(issueDate.getTime() + 14 * 86400_000);

    const inv = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ctx.agencyId, "INVOICE", agency.invoicePrefix || "INV-");
      const created = await tx.invoice.create({
        data: {
          agencyId: ctx.agencyId, number, clientId, caseId, currency, status: "ISSUED",
          issueDate, dueDate, notes: String(fd.get("notes") || "") || null,
          subtotal: subtotal.toFixed(2), discount: discount.toFixed(2), tax: taxTotal.toFixed(2), total: total.toFixed(2),
          createdById: ctx.user.id,
          items: { create: items },
        },
      });
      await tx.deadline.create({
        data: {
          agencyId: ctx.agencyId, title: `Invoice ${number} due`, kind: "PAYMENT", dueDate, clientId, caseId,
          sourceType: "Invoice", sourceId: created.id, ownerId: ctx.user.id,
        },
      });
      await audit(ctx, "CREATE_INVOICE", "Invoice", created.id, `Created ${number} (${currency} ${total.toFixed(2)})`, undefined, tx);
      return created;
    });

    revalidatePath("/finance");
    revalidatePath("/finance/invoices");
    return { id: inv.id };
  });
}

export async function recordPaymentAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("finance", "create");
    const invoiceId = String(fd.get("invoiceId") || "");
    const amount = new Decimal(String(fd.get("amount") || "0"));
    if (amount.lte(0)) throw new AppError("Payment amount must be greater than zero.");
    const method = String(fd.get("method") || "BANK_TRANSFER");
    const reference = String(fd.get("reference") || "").trim();
    const receivedStr = String(fd.get("receivedAt") || "");
    const receivedAt = receivedStr ? new Date(`${receivedStr}T00:00:00.000Z`) : new Date();
    const confirmNow = fd.get("confirmNow") === "on";

    const inv = await db.invoice.findFirst({ where: { id: invoiceId, agencyId: ctx.agencyId } });
    if (!inv) throw new AppError("Invoice not found.", 404);
    if (inv.status === "VOID") throw new AppError("Cannot record payment against a void invoice.");

    const remaining = new Decimal(inv.total.toString()).minus(inv.paid.toString()).minus(inv.credited.toString());
    if (amount.gt(remaining)) throw new AppError(`Payment exceeds remaining invoice balance (${inv.currency} ${remaining.toFixed(2)}).`);

    await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ctx.agencyId, "PAYMENT", "PAY-");
      const payment = await tx.payment.create({
        data: {
          agencyId: ctx.agencyId, number, clientId: inv.clientId, amount: amount.toFixed(2),
          currency: inv.currency, method, reference: reference || null, receivedAt,
          status: confirmNow ? "CONFIRMED" : "PENDING_VERIFICATION",
          verifiedById: confirmNow ? ctx.user.id : null,
          verifiedAt: confirmNow ? new Date() : null,
          createdById: ctx.user.id,
          allocations: { create: { invoiceId: inv.id, amount: amount.toFixed(2) } },
        },
      });

      if (confirmNow) {
        const newPaid = new Decimal(inv.paid.toString()).plus(amount);
        const bal = new Decimal(inv.total.toString()).minus(newPaid).minus(inv.credited.toString());
        const status = bal.lte(0) ? "PAID" : "PARTIALLY_PAID";
        await tx.invoice.update({ where: { id: inv.id }, data: { paid: newPaid.toFixed(2), status } });
        if (status === "PAID") {
          await tx.deadline.updateMany({ where: { agencyId: ctx.agencyId, sourceType: "Invoice", sourceId: inv.id }, data: { completedAt: new Date() } });
        }
      }
      await audit(ctx, "RECORD_PAYMENT", "Payment", payment.id, `Recorded ${number} (${inv.currency} ${amount.toFixed(2)}) for ${inv.number}`, undefined, tx);
    });

    revalidatePath(`/finance/invoices/${invoiceId}`);
    revalidatePath("/finance/invoices");
    revalidatePath("/finance/payments");
    revalidatePath("/finance");
    return confirmNow ? "Payment recorded and confirmed." : "Payment recorded (pending verification).";
  });
}

export async function confirmPaymentAction(paymentId: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("finance", "approve");
    const p = await db.payment.findFirst({ where: { id: paymentId, agencyId: ctx.agencyId }, include: { allocations: true } });
    if (!p) throw new AppError("Payment not found.", 404);
    if (p.status === "CONFIRMED") return "Already confirmed.";

    await db.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: p.id }, data: { status: "CONFIRMED", verifiedById: ctx.user.id, verifiedAt: new Date() } });
      for (const al of p.allocations) {
        const inv = await tx.invoice.findUniqueOrThrow({ where: { id: al.invoiceId } });
        const newPaid = new Decimal(inv.paid.toString()).plus(al.amount.toString());
        const bal = new Decimal(inv.total.toString()).minus(newPaid).minus(inv.credited.toString());
        const status = bal.lte(0) ? "PAID" : "PARTIALLY_PAID";
        await tx.invoice.update({ where: { id: inv.id }, data: { paid: newPaid.toFixed(2), status } });
        if (status === "PAID") {
          await tx.deadline.updateMany({ where: { agencyId: ctx.agencyId, sourceType: "Invoice", sourceId: inv.id }, data: { completedAt: new Date() } });
        }
      }
      await audit(ctx, "CONFIRM_PAYMENT", "Payment", p.id, `Confirmed ${p.number}`, undefined, tx);
    });

    revalidatePath("/finance/payments");
    revalidatePath("/finance/invoices");
    revalidatePath("/finance");
    return "Payment confirmed.";
  });
}

export async function reconcilePaymentAction(paymentId: string): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("finance", "approve");
    await db.payment.updateMany({ where: { id: paymentId, agencyId: ctx.agencyId, status: "CONFIRMED" }, data: { reconciled: true } });
    revalidatePath("/finance/payments");
    return "Marked reconciled.";
  });
}

export async function addClientFundAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const ctx = await requireStaff("finance", "create");
    const clientId = String(fd.get("clientId") || "");
    const kind = String(fd.get("kind") || "DEPOSIT");
    const amount = new Decimal(String(fd.get("amount") || "0"));
    if (!clientId || amount.lte(0)) throw new AppError("Client and positive amount required.");
    await db.clientFundTransaction.create({
      data: {
        agencyId: ctx.agencyId, clientId, date: new Date(), kind,
        amount: amount.toFixed(2), currency: String(fd.get("currency") || "AUD"),
        description: String(fd.get("description") || kind),
        reference: String(fd.get("reference") || "") || null,
        createdById: ctx.user.id,
      },
    });
    revalidatePath("/finance/payments");
    return "Client fund transaction recorded.";
  });
}
