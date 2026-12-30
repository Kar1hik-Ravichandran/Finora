import { afterEach, describe, expect, it, vi } from "vitest";
import {
  authenticateLocalAccount, currentMonthKey, getBillOccurrences, getDaysOverdue, getDaysUntilDue,
  getLocalAccountSecurityQuestion, loadLegacyProfile, localDateKey, registerLocalAccount,
  resetLocalAccountPinWithSecurityAnswer, SECURITY_QUESTIONS, setInitialSecurityQuestion, updateLocalAccountPin,
  updateLocalAccountSecurityQuestion,
} from "./data";
import type { Bill } from "./types";

const bill: Bill = {
  id: "bill-1",
  name: "Internet",
  category: "Utilities",
  amount: 999,
  due: "2026-11-28",
  frequency: "Monthly",
  paid: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("local date helpers", () => {
  it("formats a date without UTC conversion", () => {
    const date = new Date(2026, 0, 9, 23, 30);
    expect(localDateKey(date)).toBe("2026-01-09");
  });

  it("formats the current month as YYYY-MM", () => {
    const date = new Date(2026, 11, 25);
    expect(currentMonthKey(date)).toBe("2026-12");
  });
});

describe("local account PIN updates", () => {
  it("requires the current PIN and replaces its verifier with the new PIN", async () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    await registerLocalAccount("person@example.com", "1234", {
      fullName: "Test User",
      email: "person@example.com",
      phone: "",
    });

    await expect(updateLocalAccountPin("0000", "5678")).resolves.toBe(false);
    await expect(updateLocalAccountPin("1234", "5678")).resolves.toBe(true);
    await expect(authenticateLocalAccount("person@example.com", "1234")).resolves.toBe(false);
    await expect(authenticateLocalAccount("person@example.com", "5678")).resolves.toBe(true);
  });

  it("rejects a new PIN that is not exactly four digits", async () => {
    await expect(updateLocalAccountPin("1234", "12a4")).rejects.toThrow("exactly four digits");
  });

  it("resets a forgotten PIN using a case-insensitive salted security question answer", async () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });

    await registerLocalAccount(
      "recover@example.com",
      "1111",
      { fullName: "Recover User", email: "recover@example.com", phone: "" },
      false,
      { question: SECURITY_QUESTIONS[0], answer: "St. Marys School" },
    );

    expect(getLocalAccountSecurityQuestion("recover@example.com")).toBe(SECURITY_QUESTIONS[0]);
    expect(values.get("finora-local-accounts")).not.toContain("St. Marys");

    await expect(resetLocalAccountPinWithSecurityAnswer("recover@example.com", "wrong", "2222"))
      .resolves.toBe("wrong_answer");
    await expect(resetLocalAccountPinWithSecurityAnswer("missing@example.com", "st. marys school", "2222"))
      .resolves.toBe("no_account");
    await expect(resetLocalAccountPinWithSecurityAnswer("recover@example.com", "  st. marys  school  ", "2222"))
      .resolves.toBe("updated");

    await expect(authenticateLocalAccount("recover@example.com", "1111")).resolves.toBe(false);
    await expect(authenticateLocalAccount("recover@example.com", "2222")).resolves.toBe(true);

    // Updating the recovery question requires the current PIN
    await expect(updateLocalAccountSecurityQuestion("9999", SECURITY_QUESTIONS[1], "Chennai")).resolves.toBe(false);
    await expect(updateLocalAccountSecurityQuestion("2222", SECURITY_QUESTIONS[1], "Chennai")).resolves.toBe(true);
    expect(getLocalAccountSecurityQuestion("recover@example.com")).toBe(SECURITY_QUESTIONS[1]);
  });

  it("allows setting an initial security question once after signup, then blocks silent overwrites", async () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });

    await registerLocalAccount("new@example.com", "4321", { fullName: "New User", email: "new@example.com", phone: "" });
    expect(getLocalAccountSecurityQuestion("new@example.com")).toBeNull();

    await expect(setInitialSecurityQuestion(SECURITY_QUESTIONS[2], "Leo")).resolves.toBe(true);
    expect(getLocalAccountSecurityQuestion("new@example.com")).toBe(SECURITY_QUESTIONS[2]);
    // Once configured, initial setup cannot overwrite it without the current PIN
    await expect(setInitialSecurityQuestion(SECURITY_QUESTIONS[0], "Other")).resolves.toBe(false);
    expect(getLocalAccountSecurityQuestion("new@example.com")).toBe(SECURITY_QUESTIONS[2]);
  });
});

describe("legacy profile lookup", () => {
  it("only returns a legacy profile for its entered email", () => {
    const values = new Map<string, string>([[
      "finora-profile",
      JSON.stringify({ fullName: "Legacy User", email: "legacy@example.com", phone: "" }),
    ]]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });

    expect(loadLegacyProfile("")).toBeNull();
    expect(loadLegacyProfile("other@example.com")).toBeNull();
    expect(loadLegacyProfile("LEGACY@example.com")?.fullName).toBe("Legacy User");
  });
});

describe("bill overdue days", () => {
  it("counts past calendar days while keeping today's and future dues non-overdue", () => {
    expect(getDaysOverdue("2026-11-29", "2026-12-27")).toBe(28);
    expect(getDaysOverdue("2026-12-27", "2026-12-27")).toBe(0);
    expect(getDaysOverdue("2026-12-28", "2026-12-27")).toBe(0);
  });

  it("counts calendar days until due while keeping past and due-today dates at zero", () => {
    expect(getDaysUntilDue("2027-01-11", "2026-12-27")).toBe(15);
    expect(getDaysUntilDue("2026-12-27", "2026-12-27")).toBe(0);
    expect(getDaysUntilDue("2026-12-26", "2026-12-27")).toBe(0);
  });
});

describe("recurring bill dates", () => {
  it("supports custom month intervals and anchors dates at month end", () => {
    expect(getBillOccurrences({
      ...bill,
      due: "2026-01-31",
      frequency: "Every 7 months",
      occurrences: [
        { due: "2026-01-31", paid: true },
        { due: "2026-08-31", paid: true },
      ],
    }).map(({ due }) => due)).toEqual([
      "2026-01-31",
      "2026-08-31",
      "2027-03-31",
    ]);
  });

  it("keeps an unpaid occurrence active instead of previewing a new cycle", () => {
    const billWithStalePreview = {
      ...bill,
      occurrences: [
        { due: "2026-11-28", paid: false },
        { due: "2026-12-28", paid: false },
      ],
    };

    expect(getBillOccurrences(billWithStalePreview).map(({ due, paid }) => ({ due, paid }))).toEqual([
      { due: "2026-11-28", paid: false },
    ]);
  });

  it("moves a paid occurrence to history and advances the existing schedule", () => {
    const paidBill = {
      ...bill,
      occurrences: [
        { due: "2026-11-28", paid: true, paymentTransactionId: "transaction-1" },
        { due: "2026-12-28", paid: false },
      ],
    };

    expect(getBillOccurrences(paidBill).map(({ due, paid }) => ({ due, paid }))).toEqual([
      { due: "2026-11-28", paid: true },
      { due: "2026-12-28", paid: false },
    ]);
  });

  it("keeps month-end dates anchored when shorter months are crossed", () => {
    expect(getBillOccurrences({
      ...bill,
      due: "2026-01-31",
      occurrences: [
        { due: "2026-01-31", paid: true },
        { due: "2026-02-28", paid: true },
      ],
    }).map(({ due }) => due)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
    ]);
  });

  it("schedules the next weekly occurrence only after the current one is paid", () => {
    const weeklyBill = { ...bill, due: "2026-12-27", frequency: "Weekly" };
    expect(getBillOccurrences(weeklyBill).map(({ due }) => due)).toEqual(["2026-12-27"]);
    expect(getBillOccurrences({
      ...weeklyBill,
      occurrences: [{ due: "2026-12-27", paid: true }],
    }).map(({ due }) => due)).toEqual(["2026-12-27", "2027-01-03"]);
  });

  it("advances quarterly and yearly bills by their selected frequency", () => {
    expect(getBillOccurrences({
      ...bill,
      due: "2026-01-31",
      frequency: "Quarterly",
      occurrences: [
        { due: "2026-01-31", paid: true },
        { due: "2026-04-30", paid: true },
        { due: "2026-07-31", paid: true },
      ],
    }).map(({ due }) => due)).toEqual([
      "2026-01-31",
      "2026-04-30",
      "2026-07-31",
      "2026-10-31",
    ]);
    expect(getBillOccurrences({
      ...bill,
      due: "2024-02-29",
      frequency: "Yearly",
      occurrences: [
        { due: "2024-02-29", paid: true },
        { due: "2025-02-28", paid: true },
        { due: "2026-02-28", paid: true },
      ],
    }).map(({ due }) => due)).toEqual([
      "2024-02-29",
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
    ]);
  });
});
