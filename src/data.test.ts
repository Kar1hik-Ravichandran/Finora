import { describe, expect, it } from "vitest";
import { currentMonthKey, localDateKey } from "./data";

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
