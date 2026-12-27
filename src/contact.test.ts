import { describe, expect, it } from "vitest";
import { createContactMailto } from "./contact";

describe("contact email draft", () => {
  it("encodes spaces and keeps plus signs as literal message content", () => {
    const mailto = createContactMailto({
      name: "Karthik + Finora",
      email: "karthik+finora@example.com",
      topic: "Suggestion",
      message: "Please improve the budget page.",
    });
    const parsed = new URL(mailto);

    expect(mailto).not.toContain("+");
    expect(parsed.searchParams.get("subject")).toBe("[Finora] Suggestion");
    expect(parsed.searchParams.get("body")).toBe([
      "Hello Karthik,",
      "",
      "Please improve the budget page.",
      "",
      "Best regards,",
      "Karthik + Finora",
      "Reply-to email: karthik+finora@example.com",
    ].join("\r\n"));
  });
});
