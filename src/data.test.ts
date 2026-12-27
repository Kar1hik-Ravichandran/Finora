import { describe, expect, it } from "vitest";
import { currentMonthKey, getBillOccurrences, getDaysOverdue, getDaysUntilDue, localDateKey } from "./data";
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
