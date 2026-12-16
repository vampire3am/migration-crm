import { revalidatePath, revalidateTag } from "next/cache";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/server/auth";
import { audit } from "@/server/audit";
import { Card, Field, PageHeader } from "@/components/ui";
import { TIMEZONES } from "@/lib/utils";

export default async function SettingsPage() {
  const ctx = await requireStaff("settings");
  const agency = await db.agency.findUniqueOrThrow({ where: { id: ctx.agencyId } });

  async function saveSettings(fd: FormData) {
    "use server";
    const c = await requireStaff("settings", "manage");
    await db.agency.update({
      where: { id: c.agencyId },
      data: {
        name: String(fd.get("name") || agency.name).trim(),
        legalName: String(fd.get("legalName") || "") || null,
        abn: String(fd.get("abn") || "") || null,
        email: String(fd.get("email") || "") || null,
        phone: String(fd.get("phone") || "") || null,
        address: String(fd.get("address") || "") || null,
        primaryColor: String(fd.get("primaryColor") || "#2563EB"),
        timezone: String(fd.get("timezone") || "Australia/Sydney"),
        currency: String(fd.get("currency") || "AUD"),
        invoicePrefix: String(fd.get("invoicePrefix") || "INV-"),
        taxName: String(fd.get("taxName") || "GST"),
        taxRate: Number(fd.get("taxRate") || 10),
        paymentInstructions: String(fd.get("paymentInstructions") || "") || null,
        publicFormEnabled: fd.get("publicFormEnabled") === "on",
      },
    });
    await audit(c, "UPDATE_SETTINGS", "Agency", c.agencyId, "Updated agency settings");
    revalidateTag("agency-header");
    revalidatePath("/settings");
    revalidatePath("/", "layout");
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Agency Settings"
        subtitle="Branding, regional defaults, tax, invoice numbering, and payment instructions"
        actions={<Link href="/settings/security" className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Account & 2FA Security</Link>}
      />
      <Card className="p-5 max-w-3xl">
        <form action={saveSettings} className="grid gap-4 sm:grid-cols-2">
          <Field label="Agency Name" required><input name="name" defaultValue={agency.name} required className="input" /></Field>
          <Field label="Legal Entity Name"><input name="legalName" defaultValue={agency.legalName || ""} className="input" /></Field>
          <Field label="ABN"><input name="abn" defaultValue={agency.abn || ""} className="input font-mono" /></Field>
          <Field label="Primary Colour"><input name="primaryColor" type="color" defaultValue={agency.primaryColor} className="h-9 w-20 rounded border border-border bg-surface p-1" /></Field>
          <Field label="Email"><input name="email" type="email" defaultValue={agency.email || ""} className="input" /></Field>
          <Field label="Phone"><input name="phone" defaultValue={agency.phone || ""} className="input" /></Field>
          <Field label="Address" className="sm:col-span-2"><input name="address" defaultValue={agency.address || ""} className="input" /></Field>
          <Field label="Default Timezone">
            <select name="timezone" defaultValue={agency.timezone} className="input">
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </Field>
          <Field label="Default Currency"><select name="currency" defaultValue={agency.currency} className="input"><option>AUD</option><option>NPR</option></select></Field>
          <Field label="Invoice Prefix"><input name="invoicePrefix" defaultValue={agency.invoicePrefix} className="input font-mono" /></Field>
          <Field label="Tax Rate (%)"><input name="taxRate" type="number" step="0.1" defaultValue={String(agency.taxRate)} className="input" /></Field>
          <Field label="Bank / Payment Instructions (shown on PDF invoices)" className="sm:col-span-2">
            <textarea name="paymentInstructions" defaultValue={agency.paymentInstructions || ""} rows={3} className="input" placeholder="BSB: 000-000, Account: 00000000" />
          </Field>
          <label className="sm:col-span-2 flex items-center gap-2 text-[13px]">
            <input type="checkbox" name="publicFormEnabled" defaultChecked={agency.publicFormEnabled} /> Enable public website enquiry form
          </label>
          {can(ctx, "settings", "manage") && (
            <div className="sm:col-span-2"><button type="submit" className="h-9 rounded-md bg-primary px-4 text-[13px] font-medium text-white">Save Settings</button></div>
          )}
        </form>
      </Card>
    </div>
  );
}
