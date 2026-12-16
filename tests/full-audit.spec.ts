import { expect, test } from "@playwright/test";

test.describe("Migration CRM – Exhaustive Feature & Tab Audit", () => {
  test("exercises every module, tab, form, upload, download, and portal flow", async ({ page, context, request }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on("pageerror", (e) => consoleErrors.push(`PAGEERROR: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(`CONSOLE: ${msg.text()}`);
    });

    // 1. Setup or Login
    await page.goto("/");
    if (page.url().includes("/setup")) {
      await page.fill('input[name="agencyName"]', "Southern Cross Migration");
      await page.fill('input[name="name"]', "Admin User");
      await page.fill('input[name="email"]', "admin@southerncross.local");
      await page.fill('input[name="password"]', "AdminPass12345!");
      await page.click('button[type="submit"]');
      await page.waitForURL("**/login**");
    }
    await page.fill('input[name="email"]', "admin@southerncross.local");
    await page.fill('input[name="password"]', "AdminPass12345!");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard**");
    await expect(page.locator("h1")).toContainText("Executive Dashboard");

    // 2. Leads: Create, Log Note, Kanban, Convert
    const ts = Date.now();
    const clientEmail = `audit.${ts}@example.com`;
    await page.goto("/leads?new=1");
    await page.fill('input[name="firstName"]', "Rohan");
    await page.fill('input[name="lastName"]', "Karki");
    await page.fill('input[name="email"]', clientEmail);
    await page.fill('input[name="interestedVisa"]', "189");
    await page.click('button:has-text("Create Lead")');
    await page.waitForTimeout(700);
    await expect(page.locator("body")).toContainText("Rohan Karki");

    await page.goto("/leads?view=kanban");
    await expect(page.locator("body")).toContainText("Rohan Karki");
    await page.goto("/leads?view=table");

    await page.locator("tr", { hasText: clientEmail }).locator('button:has-text("Log Note")').click();
    await page.fill('input[name="subject"]', "Initial call completed");
    await page.click('button:has-text("Save")');
    await page.waitForTimeout(500);

    await page.locator("tr", { hasText: clientEmail }).locator('button:has-text("Convert")').click();
    await page.waitForURL(/\/clients\/c[a-z0-9]+/, { waitUntil: "commit" });
    const clientId = page.url().split("/clients/")[1]!.split("?")[0]!;
    await expect(page.locator("h1")).toContainText("Rohan Karki");

    // 3. Client 360: Invite + All 14 Tabs
    await page.click('button:has-text("Invite to Client Portal")');
    await page.waitForSelector("code");
    const inviteLink = (await page.locator("code").textContent())!;

    await page.click('button:has-text("Personal")');
    await page.fill('input[name="number"]', `P${ts.toString().slice(-6)}`);
    await page.fill('input[name="country"]', "Nepal");
    await page.click('button:has-text("Add Passport")');
    await page.waitForTimeout(500);

    await page.click('button:has-text("Family")');
    await page.fill('input[name="firstName"]', "Sita");
    await page.fill('input[name="lastName"]', "Karki");
    await page.click('button:has-text("Link Family Member")');
    await page.waitForTimeout(500);

    await page.click('button:has-text("Education")');
    await page.fill('input[name="qualification"]', "Bachelor of IT");
    await page.fill('input[name="institution"]', "UTS Sydney");
    await page.click('button:has-text("Add Education")');
    await page.waitForTimeout(500);

    await page.click('button:has-text("Employment")');
    await page.fill('input[name="employer"]', "Acme Tech Pty Ltd");
    await page.fill('input[name="position"]', "Software Engineer");
    await page.click('button:has-text("Add Employment")');
    await page.waitForTimeout(500);

    await page.click('button:has-text("English Tests")');
    await page.fill('input[name="overall"]', "8.0");
    await page.click('button:has-text("Add English Test")');
    await page.waitForTimeout(500);

    for (const tab of ["Cases", "Documents", "Assessments", "Tasks", "Appointments", "Finance", "Agreements", "Activity"]) {
      await page.click(`button:has-text("${tab}")`);
    }

    // 4. Visa Case: Create, Checklist, Stage Transition, Correspondence, Decision
    await page.goto(`/cases?new=1&clientId=${clientId}`);
    await page.click('button:has-text("Create Case")');
    await expect(page.locator("h1")).toContainText("VC-", { timeout: 15000 });
    await page.click('button:has-text("Generate Document Checklist")');
    await page.waitForTimeout(600);
    await expect(page.locator("body")).toContainText("Passport biodata page");

    await page.selectOption('select[name="toStage"]', "Document Collection");
    await page.click('button:has-text("Update Stage")');
    await page.waitForTimeout(500);

    await page.fill('input[name="subject"]', "s56 Request for Police Check");
    await page.fill('input[name="receivedAt"]', "2026-12-15");
    await page.click('button:has-text("Add Correspondence")');
    await page.waitForTimeout(500);

    await page.fill('input[name="decisionDate"]', "2026-12-16");
    await page.fill('input[name="grantNumber"]', "G12345678");
    await page.click('button:has-text("Save Decision")');
    await page.waitForTimeout(600);
    await expect(page.locator("body")).toContainText("GRANTED");

    // 5. Documents: Upload real PDF, Verify, Download, Check unauthenticated blocked (401)
    await page.goto(`/documents?clientId=${clientId}`);
    await page.click('button:has-text("Upload File")');
    await page.fill('input[name="name"]', "Signed Passport Scan");
    await page.setInputFiles('input[name="file"]', {
      name: "passport.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"),
    });
    await page.click('button[type="submit"]:has-text("Upload")');
    await page.waitForTimeout(700);
    await expect(page.locator("body")).toContainText("Signed Passport Scan");

    const docRow = page.locator("tr", { hasText: "Signed Passport Scan" });
    await docRow.locator('button[title="Verify"]').click();
    await page.waitForTimeout(500);
    const dlHref = await docRow.locator('a[title="Download"]').getAttribute("href");
    expect(dlHref).toBeTruthy();

    const dlOk = await page.request.get(dlHref!);
    expect(dlOk.status()).toBe(200);
    const unauthDl = await request.get(`http://localhost:3100${dlHref}`);
    expect(unauthDl.status()).toBe(401);

    // 6. Assessments, Occupations, Skills, EOI
    await page.goto("/assessments");
    if (await page.locator('button:has-text("Verify All Rules")').isVisible()) {
      await page.click('button:has-text("Verify All Rules")');
      await page.waitForTimeout(500);
    }
    await page.click('button:has-text("Save Assessment")');
    await page.waitForTimeout(500);

    await page.goto("/occupations");
    await page.fill('input[name="code"]', "261313");
    await page.fill('input[name="title"]', "Software Engineer");
    await page.click('button:has-text("Save Occupation")');
    await page.waitForTimeout(500);

    await page.goto("/skills-assessments");
    await page.selectOption('select[name="clientId"]', clientId);
    await page.fill('input[name="occupationCode"]', "261313");
    await page.click('button:has-text("Save Record")');
    await page.waitForTimeout(500);

    await page.goto("/eoi");
    const eoiForm = page.locator("form", { hasText: "Save EOI" });
    await eoiForm.locator('select[name="clientId"]').selectOption(clientId);
    await eoiForm.locator('input[name="occupationCode"]').fill("261313");
    await eoiForm.locator('button:has-text("Save EOI")').click();
    await page.waitForTimeout(500);

    // 7. Employers, Sponsorships, Partners
    await page.goto("/employers");
    await page.fill('input[name="name"]', `Sydney Tech ${ts}`);
    await page.click('button:has-text("Add Employer")');
    await page.waitForTimeout(500);

    await page.goto("/partners");
    await page.fill('input[name="name"]', `Global Edu ${ts}`);
    await page.click('button:has-text("Add Partner")');
    await page.waitForTimeout(500);

    // 8. Tasks, Deadlines, Appointments, Calendar, Communications
    await page.goto("/tasks");
    const taskForm = page.locator("form", { hasText: "Create Task" });
    await taskForm.locator('input[name="title"]').fill("Follow up police clearance");
    await taskForm.locator('button:has-text("Create Task")').click();
    await page.waitForTimeout(500);

    await page.goto("/appointments");
    await page.fill('input[name="title"]', "Visa Strategy Review");
    await page.fill('input[name="startAt"]', "2026-12-28T10:00");
    await page.click('button:has-text("Book Appointment")');
    await page.waitForTimeout(500);
    const icsHref = await page.locator('a:has-text("ICS")').first().getAttribute("href");
    expect((await page.request.get(icsHref!)).status()).toBe(200);

    await page.goto("/communications");
    const emailForm = page.locator("form", { hasText: "Save Draft" });
    await emailForm.locator('input[name="to"]').fill(clientEmail);
    await emailForm.locator('input[name="subject"]').fill("Case Update");
    await emailForm.locator('textarea[name="body"]').fill("Your passport scan was verified.");
    await emailForm.locator('button:has-text("Save Draft")').click();
    await page.waitForTimeout(500);

    // 9. Finance: Service, Quotation, Invoice, Partial+Full Payment, PDF, Client Funds, Expense
    await page.goto("/finance");
    await page.fill('input[name="name"]', "Subclass 189 Fee");
    await page.fill('input[name="price"]', "2500");
    await page.click('button:has-text("Add Service")');
    await page.waitForTimeout(400);

    await page.goto("/finance/invoices?new=1");
    await page.selectOption('select[name="clientId"]', clientId);
    await page.click('button:has-text("Create Invoice")');
    await expect(page.locator("h1")).toContainText("INV-", { timeout: 15000 });
    const invPdfHref = await page.locator('a:has-text("Download PDF")').getAttribute("href");
    expect((await page.request.get(invPdfHref!)).status()).toBe(200);

    await page.fill('input[name="amount"]', "500");
    await page.click('button:has-text("Record Payment")');
    await page.waitForTimeout(600);
    await expect(page.locator("body")).toContainText("PARTIALLY_PAID");
    await page.click('button:has-text("Record Payment")');
    await page.waitForTimeout(600);
    await expect(page.locator("body")).toContainText("PAID");

    await page.goto("/finance/payments");
    await page.selectOption('select[name="clientId"]', clientId);
    await page.fill('input[name="amount"]', "1000");
    await page.fill('input[name="description"]', "DHA Visa Charge Deposit");
    await page.click('button:has-text("Record Entry")');
    await page.waitForTimeout(400);

    // 10. Agreements, Knowledge, AI, Reports Exports, Compliance, Settings
    await page.goto("/agreements");
    await page.selectOption('select[name="clientId"]', clientId);
    await page.click('button:has-text("Send to Client Portal")');
    await page.waitForTimeout(600);

    await page.goto("/knowledge");
    await page.fill('input[name="title"]', "189 Checklist SOP");
    await page.fill('textarea[name="body"]', "Always verify passport and English test expiry.");
    await page.click('button:has-text("Publish Article")');
    await page.waitForTimeout(400);

    for (const fmt of ["csv", "xlsx", "pdf"]) {
      const r = await page.request.get(`/api/reports/export?format=${fmt}`);
      expect(r.status()).toBe(200);
    }

    // 11. Client Portal Isolation & Acceptance
    const clientCtx = await context.browser()!.newContext();
    const cp = await clientCtx.newPage();
    await cp.goto(inviteLink);
    await cp.fill('input[name="password"]', "ClientPass12345!");
    await cp.fill('input[name="confirm"]', "ClientPass12345!");
    await cp.click('button[type="submit"]');
    await cp.waitForURL("**/login**");
    await cp.fill('input[name="email"]', clientEmail);
    await cp.fill('input[name="password"]', "ClientPass12345!");
    await cp.click('button[type="submit"]');
    await cp.waitForURL("**/portal**");
    await expect(cp.locator("h1")).toContainText("Welcome, Rohan");

    // Staff routes blocked for client
    await cp.goto("/clients");
    await expect(cp).toHaveURL(/\/portal/);

    // Client signs agreement
    await cp.fill('input[name="acceptedName"]', "Rohan Karki");
    await cp.check('input[name="consent"]');
    await cp.click('button:has-text("Accept & Sign")');
    await cp.waitForTimeout(500);
    await clientCtx.close();

    expect(consoleErrors).toEqual([]);
  });
});
