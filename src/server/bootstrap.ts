import "server-only";
import type { Tx } from "@/lib/db";

export const LEAD_STAGES = [
  "New Enquiry", "Contacted", "Qualified", "Consultation Booked", "Consultation Completed", "Assessment Completed",
  "Proposal Sent", "Agreement Signed", "Payment Received", "Converted", "Lost",
];

export const CASE_STAGES: { name: string; approval?: boolean; docs?: boolean; terminal?: boolean; tasks?: string[] }[] = [
  { name: "Onboarding", tasks: ["Complete client onboarding and conflict check"] },
  { name: "Agreement Pending", tasks: ["Send service agreement to client"] },
  { name: "Payment Pending", tasks: ["Confirm initial payment received"] },
  { name: "Document Collection", tasks: ["Send document checklist to client"] },
  { name: "Document Verification", tasks: ["Verify uploaded documents"] },
  { name: "Application Preparation", docs: true, tasks: ["Prepare application forms"] },
  { name: "Agent Review", tasks: ["Registered agent to review application"] },
  { name: "Client Approval", approval: true, tasks: ["Obtain client approval of final application"] },
  { name: "Ready to Lodge", approval: true },
  { name: "Lodged", tasks: ["Upload lodgement acknowledgement to case documents"] },
  { name: "Awaiting Decision" },
  { name: "Further Information Requested", tasks: ["Respond to Department request before deadline"] },
  { name: "Granted", terminal: true, tasks: ["Send grant notice and visa conditions to client"] },
  { name: "Refused", terminal: true, tasks: ["Advise client of refusal and review options/deadline"] },
  { name: "Withdrawn", terminal: true },
  { name: "Closed", terminal: true },
];

const LISTING = "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing";
export const VISA_SUBCLASSES: [string, string, string, string[]][] = [
  ["189", "Skilled Independent", "Skilled Migration", ["Points-tested", "New Zealand", "Hong Kong"]],
  ["190", "Skilled Nominated", "Skilled Migration", []],
  ["491", "Skilled Work Regional (Provisional)", "Skilled Migration", ["State/Territory nominated", "Family sponsored"]],
  ["191", "Permanent Residence (Skilled Regional)", "Permanent Residence", []],
  ["482", "Skills in Demand", "Employer Sponsorship", ["Core Skills", "Specialist Skills", "Labour Agreement"]],
  ["186", "Employer Nomination Scheme", "Employer Sponsorship", ["Direct Entry", "Temporary Residence Transition", "Labour Agreement"]],
  ["494", "Skilled Employer Sponsored Regional (Provisional)", "Employer Sponsorship", ["Employer Sponsored", "Labour Agreement"]],
  ["500", "Student", "Student Visa", []],
  ["590", "Student Guardian", "Student Visa", []],
  ["485", "Temporary Graduate", "Graduate Visa", ["Post-Vocational Education Work", "Post-Higher Education Work", "Second Post-Higher Education Work"]],
  ["820", "Partner (Temporary)", "Partner Visa", []],
  ["801", "Partner (Permanent)", "Partner Visa", []],
  ["309", "Partner (Provisional)", "Partner Visa", []],
  ["100", "Partner (Migrant)", "Partner Visa", []],
  ["300", "Prospective Marriage", "Partner Visa", []],
  ["600", "Visitor", "Visitor Visa", ["Tourist", "Business Visitor", "Sponsored Family", "Approved Destination Status", "Frequent Traveller"]],
  ["103", "Parent", "Parent Visa", []],
  ["143", "Contributory Parent", "Parent Visa", []],
  ["173", "Contributory Parent (Temporary)", "Parent Visa", []],
  ["804", "Aged Parent", "Parent Visa", []],
  ["864", "Contributory Aged Parent", "Parent Visa", []],
  ["407", "Training", "Training Visa", []],
  ["417", "Working Holiday", "Working Holiday Visa", []],
  ["462", "Work and Holiday", "Working Holiday Visa", []],
];

// Points test factors (Migration Regulations 1994, Schedule 6D). Seeded as PENDING_REVIEW:
// a registered agent must verify against the official source before definitive results are allowed.
const PTS_SRC = "https://immi.homeaffairs.gov.au/help-support/tools/points-calculator";
export const POINTS_RULES: [string, string, number][] = [
  ["age", "18-24", 25], ["age", "25-32", 30], ["age", "33-39", 25], ["age", "40-44", 15], ["age", "45+", 0],
  ["english", "Competent", 0], ["english", "Proficient", 10], ["english", "Superior", 20],
  ["overseasWork", "Less than 3 years", 0], ["overseasWork", "3-4 years", 5], ["overseasWork", "5-7 years", 10], ["overseasWork", "8-10 years", 15],
  ["australianWork", "Less than 1 year", 0], ["australianWork", "1-2 years", 5], ["australianWork", "3-4 years", 10], ["australianWork", "5-7 years", 15], ["australianWork", "8-10 years", 20],
  ["employmentCap", "Maximum combined employment points", 20],
  ["education", "None recognised", 0], ["education", "Diploma or trade qualification", 10], ["education", "Recognised by assessing authority", 10],
  ["education", "Bachelor or Masters degree", 15], ["education", "Doctorate", 20],
  ["specialistEducation", "Yes", 10], ["australianStudy", "Yes", 5], ["regionalStudy", "Yes", 5],
  ["professionalYear", "Yes", 5], ["communityLanguage", "Yes", 5],
  ["partner", "Single or partner is Australian citizen/PR", 10], ["partner", "Partner with skills assessment and competent English", 10],
  ["partner", "Partner with competent English only", 5], ["partner", "Partner not eligible for points", 0],
  ["stateNomination", "Nominated by State/Territory (190)", 5], ["regionalNomination", "Nominated or sponsored for regional (491)", 15],
  ["passMark", "Minimum points to be invited", 65],
];

const AUTHORITIES: [string, string, string][] = [
  ["ACS", "Australian Computer Society", "https://www.acs.org.au"],
  ["VETASSESS", "VETASSESS", "https://www.vetassess.com.au"],
  ["EA", "Engineers Australia", "https://www.engineersaustralia.org.au"],
  ["TRA", "Trades Recognition Australia", "https://www.tradesrecognitionaustralia.gov.au"],
  ["ANMAC", "Australian Nursing and Midwifery Accreditation Council", "https://www.anmac.org.au"],
  ["CPAA", "CPA Australia", "https://www.cpaaustralia.com.au"],
  ["CAANZ", "Chartered Accountants Australia and New Zealand", "https://www.charteredaccountantsanz.com"],
  ["IPA", "Institute of Public Accountants", "https://www.publicaccountants.org.au"],
  ["AITSL", "Australian Institute for Teaching and School Leadership", "https://www.aitsl.edu.au"],
];

const STATES: [string, string][] = [
  ["NSW", "https://www.nsw.gov.au/visas-and-migration"],
  ["VIC", "https://liveinmelbourne.vic.gov.au"],
  ["QLD", "https://migration.qld.gov.au"],
  ["SA", "https://migration.sa.gov.au"],
  ["WA", "https://migration.wa.gov.au"],
  ["TAS", "https://www.migration.tas.gov.au"],
  ["NT", "https://theterritory.com.au/migrate"],
  ["ACT", "https://www.act.gov.au/migration"],
];

const CHECKLISTS: { name: string; subclass: string | null; appliesTo: string; items: [string, string, string?][] }[] = [
  {
    name: "General – primary applicant", subclass: null, appliesTo: "PRIMARY",
    items: [
      ["Passport biodata page", "Identity"], ["Birth certificate", "Identity"], ["National identity card", "Identity"],
      ["Passport-size photograph", "Identity"], ["Change of name evidence", "Identity", "nameChanged"],
      ["Police clearance certificates", "Character"], ["Health examinations (HAP ID)", "Health"],
      ["Current Australian visa grant notice", "Immigration", "inAustralia"], ["Curriculum vitae", "Employment"],
      ["Marriage certificate or relationship evidence", "Relationship", "hasPartner"],
    ],
  },
  {
    name: "Skilled migration – primary applicant", subclass: "189", appliesTo: "PRIMARY",
    items: [
      ["Skills assessment outcome letter", "Skills"], ["English test result", "English"], ["Qualification certificates", "Education"],
      ["Academic transcripts", "Education"], ["Employment reference letters", "Employment"], ["Payslips and tax records", "Employment"],
      ["EOI points evidence summary", "Skills"],
    ],
  },
  { name: "Partner/secondary applicant", subclass: null, appliesTo: "PARTNER", items: [["Passport biodata page", "Identity"], ["Birth certificate", "Identity"], ["Police clearance certificates", "Character"], ["English evidence or VAC2 acknowledgement", "English"]] },
  { name: "Child dependant", subclass: null, appliesTo: "CHILD", items: [["Passport biodata page", "Identity"], ["Full birth certificate", "Identity"], ["Custody/consent evidence (Form 1229) if applicable", "Family"]] },
];

const EMAIL_TEMPLATES: [string, string, string | null, string][] = [
  ["Welcome", "EMAIL", "Welcome to {{agency.name}}", "Dear {{client.firstName}},\n\nThank you for choosing {{agency.name}}. Your client number is {{client.number}}.\n\nKind regards,\n{{user.name}}"],
  ["Document request", "EMAIL", "Documents required for your application", "Dear {{client.firstName}},\n\nPlease upload the outstanding documents through your client portal.\n\nKind regards,\n{{user.name}}"],
  ["Appointment reminder", "EMAIL", "Appointment reminder", "Dear {{client.firstName}},\n\nThis is a reminder of your upcoming appointment with {{agency.name}}.\n\nKind regards"],
  ["Payment reminder", "EMAIL", "Invoice payment reminder", "Dear {{client.firstName}},\n\nOur records show an outstanding balance on your account. Payment instructions are on your invoice.\n\nKind regards"],
  ["Document request (SMS)", "SMS", null, "Hi {{client.firstName}}, {{agency.name}} here. Please upload your outstanding documents via the client portal."],
  ["Follow-up (WhatsApp)", "WHATSAPP", null, "Hello {{client.firstName}}, this is {{user.name}} from {{agency.name}}. Following up on your enquiry."],
];

const AGREEMENT = `SERVICE AGREEMENT

This agreement is between {{agency.name}} (ABN {{agency.abn}}) and {{client.fullName}} (client number {{client.number}}).

1. Services
The agency will provide immigration assistance in relation to: {{case.description}}.

2. Fees
Professional fees and estimated disbursements are set out in the attached quotation/invoice. Government visa application charges are payable to the Department of Home Affairs and are separate from professional fees.

3. Client obligations
The client agrees to provide complete, true and correct information and documents.

4. Client money
Any money received in advance for services not yet provided will be held in accordance with applicable client account requirements.

5. Privacy
The agency will handle personal information in accordance with its privacy policy.

[TEMPLATE NOTICE: This template must be reviewed by a registered migration agent / legal professional for compliance with the Code of Conduct for registered migration agents before use.]`;

export async function bootstrapAgency(tx: Tx, agencyId: string, userId: string) {
  await tx.pipelineStage.createMany({
    data: LEAD_STAGES.map((name, position) => ({ agencyId, name, position, isWon: name === "Converted", isLost: name === "Lost" })),
  });
  await tx.workflow.create({
    data: {
      agencyId, name: "Standard visa application", isDefault: true,
      stages: {
        create: CASE_STAGES.map((s, position) => ({
          name: s.name, position, requiresApproval: !!s.approval, requiresDocsVerified: !!s.docs, isTerminal: !!s.terminal, autoTasks: s.tasks ?? [],
        })),
      },
    },
  });
  await tx.visaSubclass.createMany({
    data: VISA_SUBCLASSES.map(([code, name, category, streams]) => ({ agencyId, code, name, category, streams, sourceUrl: LISTING })),
  });
  await tx.assessmentRule.createMany({
    data: POINTS_RULES.map(([factor, option, points], position) => ({
      agencyId, factor, option, points, position, sourceUrl: PTS_SRC, verification: "PENDING_REVIEW", version: "2024.1",
    })),
  });
  await tx.assessingAuthority.createMany({ data: AUTHORITIES.map(([code, name, website]) => ({ agencyId, code, name, website })) });
  await tx.stateProgram.createMany({
    data: STATES.flatMap(([state, url]) => ["190", "491"].map((subclass) => ({
      agencyId, state, subclass, name: `${state} ${subclass} nomination program`, sourceUrl: url, checklist: [],
    }))),
  });
  for (const c of CHECKLISTS) {
    await tx.checklistTemplate.create({
      data: {
        agencyId, name: c.name, subclassCode: c.subclass, appliesTo: c.appliesTo,
        items: { create: c.items.map(([name, category, condition], position) => ({ name, category, condition, position })) },
      },
    });
  }
  await tx.emailTemplate.createMany({ data: EMAIL_TEMPLATES.map(([name, kind, subject, body]) => ({ agencyId, name, kind, subject, body })) });
  await tx.agreementTemplate.create({ data: { agencyId, name: "Standard service agreement", body: AGREEMENT } });
  await tx.newsSource.createMany({
    data: [
      { agencyId, name: "ABC News – Just In", url: "https://www.abc.net.au/news/feed/51120/rss.xml", category: "National" },
      { agencyId, name: "SBS News", url: "https://www.sbs.com.au/news/feed", category: "National" },
      { agencyId, name: "The Guardian – Australia news", url: "https://www.theguardian.com/australia-news/rss", category: "National" },
    ],
  });
  await tx.branch.create({ data: { agencyId, name: "Head Office" } }).then((b) => tx.user.update({ where: { id: userId }, data: { branchId: b.id } }));
}
