import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { hashPassword, passwordProblems, verifyPassword } from "../src/lib/crypto";
import { DEFAULT_PERMISSIONS } from "../src/lib/permissions";
import { sanitizeFilename } from "../src/server/storage";

describe("Crypto & Password Policy", () => {
  it("hashes and verifies passwords with scrypt", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPass123!", hash)).toBe(false);
  });

  it("enforces password complexity", () => {
    expect(passwordProblems("short")).not.toBeNull();
    expect(passwordProblems("alllowercase123")).not.toBeNull();
    expect(passwordProblems("ValidPassword123")).toBeNull();
  });
});

describe("Permissions & Security", () => {
  it("blocks clients from staff resources", () => {
    expect(DEFAULT_PERMISSIONS.CLIENT).toEqual({});
    expect(DEFAULT_PERMISSIONS.AGENCY_ADMIN.settings).toContain("manage");
    expect(DEFAULT_PERMISSIONS.ACCOUNTANT.cases).toEqual(["view"]);
  });

  it("sanitizes unsafe filenames", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("my file (1).pdf")).toBe("my_file__1_.pdf");
  });
});

describe("Decimal Finance Calculations", () => {
  it("avoids floating point rounding errors", () => {
    const qty = new Decimal("3");
    const price = new Decimal("33.33");
    const sub = qty.mul(price).toDecimalPlaces(2);
    const tax = sub.mul("10").div(100).toDecimalPlaces(2);
    expect(sub.toFixed(2)).toBe("99.99");
    expect(tax.toFixed(2)).toBe("10.00");
    expect(sub.plus(tax).toFixed(2)).toBe("109.99");
  });
});
