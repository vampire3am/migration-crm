import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { nextNumber } from "@/server/audit";
import { Card, Field } from "@/components/ui";
import { redirect } from "next/navigation";

export default async function PublicEnquiryPage({ params, searchParams }: {
  params: Promise<{ publicKey: string }>;
  searchParams: Promise<{ sent?: string }>;
}) {
  const { publicKey } = await params;
  const sp = await searchParams;
  const agency = await db.agency.findUnique({ where: { publicKey } });
  if (!agency || !agency.publicFormEnabled || agency.suspendedAt) notFound();

  async function submitEnquiry(fd: FormData) {
    "use server";
    // Basic honeypot abuse prevention
    if (String(fd.get("website") || "").trim()) return;
    const firstName = String(fd.get("firstName") || "").trim();
    const lastName = String(fd.get("lastName") || "").trim();
    const email = String(fd.get("email") || "").trim().toLowerCase();
    const phone = String(fd.get("phone") || "").trim();
    const interestedVisa = String(fd.get("interestedVisa") || "").trim();
    const message = String(fd.get("message") || "").trim();
    if (!firstName || !email) return;

    const ag = await db.agency.findUnique({ where: { publicKey } });
    if (!ag || !ag.publicFormEnabled) return;

    await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, ag.id, "LEAD", "LD-");
      await tx.lead.create({
        data: {
          agencyId: ag.id, number, firstName, lastName: lastName || null, email, phone: phone || null,
          source: "Website", stage: "New Enquiry", interestedVisa: interestedVisa || null, message: message || null, score: 45,
        },
      });
    });
    redirect(`/enquiry/${publicKey}?sent=1`);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-lg">
        <div className="mb-5 text-center">
          <h1 className="text-[22px] font-semibold text-fg">{agency.name}</h1>
          <p className="mt-1 text-[13px] text-muted">Migration & Visa Enquiry Form</p>
        </div>
        {sp.sent ? (
          <Card className="p-6 text-center">
            <p className="text-[15px] font-medium text-success">Thank you. Your enquiry has been received.</p>
            <p className="mt-1 text-[13px] text-muted">Our migration team will review your details and contact you shortly.</p>
          </Card>
        ) : (
          <Card className="p-6">
            <form action={submitEnquiry} className="grid gap-3 sm:grid-cols-2">
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
              <Field label="First Name" required><input name="firstName" required className="input" /></Field>
              <Field label="Last Name"><input name="lastName" className="input" /></Field>
              <Field label="Email" required><input name="email" type="email" required className="input" /></Field>
              <Field label="Phone"><input name="phone" className="input" /></Field>
              <Field label="Visa / Pathway of Interest" className="sm:col-span-2">
                <input name="interestedVisa" className="input" placeholder="e.g. Skilled 189/190, Partner 820, Student 500" />
              </Field>
              <Field label="How can we help?" className="sm:col-span-2"><textarea name="message" className="input" /></Field>
              <div className="sm:col-span-2">
                <button type="submit" className="h-10 w-full rounded-md bg-primary font-medium text-white hover:bg-primary-hover">
                  Submit Enquiry
                </button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
