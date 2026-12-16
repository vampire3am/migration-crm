import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

function wrapText(text: string, maxChars = 88) {
  const lines: string[] = [];
  for (const para of text.replace(/\r/g, "").split("\n")) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    let cur = "";
    for (const word of para.split(/\s+/)) {
      if ((cur + " " + word).trim().length > maxChars) {
        if (cur) lines.push(cur);
        cur = word;
      } else {
        cur = (cur + " " + word).trim();
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

export async function generateInvoicePdf(opts: {
  agencyName: string;
  agencyAbn?: string | null;
  agencyAddress?: string | null;
  paymentInstructions?: string | null;
  invoiceNumber: string;
  status: string;
  issueDate: string;
  dueDate: string;
  clientName: string;
  clientEmail?: string | null;
  currency: string;
  items: { description: string; category: string; quantity: string; unitPrice: string; amount: string }[];
  subtotal: string;
  tax: string;
  discount: string;
  total: string;
  paid: string;
  balance: string;
}) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595, 842]);
  const { height } = page.getSize();
  let y = height - 50;

  page.drawText(opts.agencyName, { x: 50, y, size: 18, font: bold, color: rgb(0.06, 0.09, 0.16) });
  page.drawText(`TAX INVOICE ${opts.invoiceNumber}`, { x: 370, y, size: 14, font: bold, color: rgb(0.15, 0.39, 0.92) });
  y -= 18;
  if (opts.agencyAbn) { page.drawText(`ABN: ${opts.agencyAbn}`, { x: 50, y, size: 9, font }); y -= 13; }
  if (opts.agencyAddress) { page.drawText(opts.agencyAddress.slice(0, 70), { x: 50, y, size: 9, font }); y -= 13; }

  y -= 14;
  page.drawText(`Bill To: ${opts.clientName}`, { x: 50, y, size: 11, font: bold });
  page.drawText(`Status: ${opts.status}`, { x: 370, y, size: 10, font });
  y -= 14;
  if (opts.clientEmail) page.drawText(opts.clientEmail, { x: 50, y, size: 9, font });
  page.drawText(`Issue Date: ${opts.issueDate}   Due: ${opts.dueDate}`, { x: 370, y, size: 9, font });

  y -= 28;
  page.drawRectangle({ x: 50, y: y - 4, width: 495, height: 20, color: rgb(0.95, 0.96, 0.98) });
  page.drawText("Description", { x: 56, y: y + 2, size: 9, font: bold });
  page.drawText("Category", { x: 290, y: y + 2, size: 9, font: bold });
  page.drawText("Qty", { x: 375, y: y + 2, size: 9, font: bold });
  page.drawText("Price", { x: 420, y: y + 2, size: 9, font: bold });
  page.drawText("Amount", { x: 485, y: y + 2, size: 9, font: bold });
  y -= 20;

  for (const it of opts.items) {
    if (y < 120) break;
    page.drawText(it.description.slice(0, 42), { x: 56, y, size: 9, font });
    page.drawText(it.category.slice(0, 14), { x: 290, y, size: 9, font });
    page.drawText(it.quantity, { x: 375, y, size: 9, font });
    page.drawText(`${opts.currency} ${it.unitPrice}`, { x: 420, y, size: 9, font });
    page.drawText(`${opts.currency} ${it.amount}`, { x: 485, y, size: 9, font });
    y -= 16;
  }

  y -= 16;
  const totals: [string, string, boolean?][] = [
    ["Subtotal", `${opts.currency} ${opts.subtotal}`],
    ["Discount", `${opts.currency} ${opts.discount}`],
    ["Tax", `${opts.currency} ${opts.tax}`],
    ["Total", `${opts.currency} ${opts.total}`, true],
    ["Paid", `${opts.currency} ${opts.paid}`],
    ["Balance Due", `${opts.currency} ${opts.balance}`, true],
  ];
  for (const [k, v, isBold] of totals) {
    page.drawText(k, { x: 380, y, size: 10, font: isBold ? bold : font });
    page.drawText(v, { x: 470, y, size: 10, font: isBold ? bold : font });
    y -= 16;
  }

  if (opts.paymentInstructions) {
    y -= 14;
    page.drawText("Payment Instructions:", { x: 50, y, size: 10, font: bold });
    y -= 14;
    for (const line of wrapText(opts.paymentInstructions, 85).slice(0, 6)) {
      page.drawText(line, { x: 50, y, size: 9, font });
      y -= 12;
    }
  }

  return Buffer.from(await pdf.save());
}

export async function generateTextPdf(title: string, subtitle: string, body: string, footer?: string) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 790;

  page.drawText(title, { x: 50, y, size: 16, font: bold });
  y -= 18;
  page.drawText(subtitle, { x: 50, y, size: 10, font, color: rgb(0.4, 0.45, 0.55) });
  y -= 24;

  for (const line of wrapText(body, 88)) {
    if (y < 60) {
      page = pdf.addPage([595, 842]);
      y = 790;
    }
    page.drawText(line, { x: 50, y, size: 10, font });
    y -= 14;
  }

  if (footer) {
    if (y < 80) {
      page = pdf.addPage([595, 842]);
      y = 790;
    }
    y -= 16;
    page.drawText(footer, { x: 50, y, size: 9, font: bold });
  }
  return Buffer.from(await pdf.save());
}
