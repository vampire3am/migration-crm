import { expect, test } from "@playwright/test";

test.describe("Migration CRM – Full End-to-End Audit", () => {
  test("complete agency journey from setup to portal, finance, documents, and reports", async ({ page, context }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (e) => consoleErrors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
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

    // 2. Create Lead & Convert to Client
    const uniqueEmail = `aarav.${Date.now()}@example.com`;
    await page.goto("/leads?new=1");
    await page.fill('input[name="firstName"]', "Aarav");
    await page.fill('input[name="lastName"]', "Sharma");
    await page.fill('input[name="email"]', uniqueEmail);
    await page.fill('input[name="interestedVisa"]', "189");
    await page.click('button:has-text("Create Lead")');
    await page.waitForTimeout(800);
    await expect(page.locator("body")).toContainText("Aarav Sharma");

    await page.click('button:has-text("Convert")');
    await page.waitForURL("**/clients/**");
    await expect(page.locator("h1")).toContainText("Aarav Sharma");
    const clientUrl = page.url();
    const clientId = clientUrl.split("/clients/")[1]!.split("?")[0]!;

    // 3. Invite Client to Portal & capture invite link
    await page.click('button:has-text("Invite to Client Portal")');
    await page.waitForSelector("code");
    const inviteLink = await page.locator("code").textContent();
    expect(inviteLink).toContain("/reset-password?token=");

    // 4. Create Visa Case & Generate Checklist
    await page.goto(`/cases?new=1&clientId=${clientId}`);
    await page.click('button:has-text("Create Case")');
    await page.waitForURL("**/cases/**");
    await expect(page.locator("h1")).toContainText("VC-");
    await page.click('button:has-text("Generate Document Checklist")');
    await page.waitForTimeout(700);
    await expect(page.locator("body")).toContainText("Passport biodata page");

    // 5. Create Invoice & Record Partial + Remaining Payment
    await page.goto("/finance/invoices?new=1");
    await page.selectOption('select[name="clientId"]', clientId);
    await page.click('button:has-text("Create Invoice")');
    await page.waitForURL("**/finance/invoices/**");
    await expect(page.locator("h1")).toContainText("INV-");
    // Partial payment (500)
    await page.fill('input[name="amount"]', "500");
    await page.click('button:has-text("Record Payment")');
    await page.waitForTimeout(700);
    await expect(page.locator("body")).toContainText("PARTIALLY_PAID");
    // Remaining payment
    await page.click('button:has-text("Record Payment")');
    await page.waitForTimeout(700);
    await expect(page.locator("body")).toContainText("PAID");

    // 6. Send Agreement
    await page.goto("/agreements");
    await page.selectOption('select[name="clientId"]', clientId);
    await page.click('button:has-text("Send to Client Portal")');
    await page.waitForTimeout(600);
    await expect(page.locator("body")).toContainText("AGR-");

    // 7. Verify all major navigation routes load cleanly
    for (const route of [
      "/workspace", "/calendar", "/tasks", "/notifications", "/family", "/employers",
      "/partners", "/subclasses", "/assessments", "/occupations", "/skills-assessments",
      "/eoi", "/sponsorships", "/documents", "/documents/templates", "/appointments",
      "/communications", "/workflows", "/finance", "/finance/quotations", "/finance/payments",
      "/finance/expenses", "/news", "/knowledge", "/ai", "/reports", "/staff", "/audit",
      "/compliance", "/settings", "/settings/security",
    ]) {
      const resp = await page.goto(route);
      expect(resp?.status(), `Route ${route} failed`).toBeLessThan(400);
    }

    // 8. Client Portal Isolation Test in separate incognito context
    const clientCtx = await context.browser()!.newContext();
    const clientPage = await clientCtx.newPage();
    await clientPage.goto(inviteLink!);
    await clientPage.fill('input[name="password"]', "ClientPass12345!");
    await clientPage.fill('input[name="confirm"]', "ClientPass12345!");
    await clientPage.click('button[type="submit"]');
    await clientPage.waitForURL("**/login**");

    await clientPage.fill('input[name="email"]', uniqueEmail);
    await clientPage.fill('input[name="password"]', "ClientPass12345!");
    await clientPage.click('button[type="submit"]');
    await clientPage.waitForURL("**/portal**");
    await expect(clientPage.locator("h1")).toContainText("Welcome, Aarav");

    // Client cannot access staff routes
    await clientPage.goto("/clients");
    await expect(clientPage).toHaveURL(/\/portal/);

    // Client accepts agreement
    await clientPage.fill('input[name="acceptedName"]', "Aarav Sharma");
    await clientPage.check('input[name="consent"]');
    await clientPage.click('button:has-text("Accept & Sign")');
    await clientPage.waitForTimeout(600);

    await clientCtx.close();

    expect(consoleErrors).toEqual([]);
  });
});
