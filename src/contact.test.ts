import { describe, expect, it } from "vitest";
import {
  createContactMailto,
  createGmailComposeUrl,
  formatContactBody,
  formatContactPlainText,
  formatContactSubject,
} from "./contact";

describe("contact email draft", () => {
  it("builds a concise subject line from the topic and message", () => {
    expect(formatContactSubject("Bug report", "Dropdown looked clipped\non mobile"))
      .toBe("[Finora · Bug report] Dropdown looked clipped");
    expect(formatContactSubject("Feedback", "   "))
      .toBe("[Finora · Feedback]");
    const longMsg = "The monthly budget card overflows slightly when I use a very long category name on small screens.";
    const subject = formatContactSubject("Bug report", longMsg);
    expect(subject.startsWith("[Finora · Bug report] ")).toBe(true);
    expect(subject.endsWith("…")).toBe(true);
    expect(subject.length).toBeLessThan(82);
  });

  it("encodes spaces and keeps plus signs as literal message content", () => {
    const mailto = createContactMailto({
      name: "Karthik + Finora",
      email: "karthik+finora@example.com",
      topic: "Suggestion",
      message: "Line one\nLine two",
      sentAt: new Date(2026, 11, 30),
    });
    const parsed = new URL(mailto);

    expect(mailto).not.toContain("+");
    expect(parsed.searchParams.get("subject")).toBe("[Finora · Suggestion] Line one");
    expect(parsed.searchParams.get("body")).toBe([
      "Hi Karthik,",
      "",
      "Line one",
      "Line two",
      "",
      "---",
      "Message details",
      "• Topic: Suggestion",
      "• From: Karthik + Finora <karthik+finora@example.com>",
      "• Date: 30 Dec 2026",
      "",
      "Best regards,",
      "Karthik + Finora",
      "karthik+finora@example.com",
    ].join("\r\n"));
  });

  it("includes optional app diagnostics as structured bullet points", () => {
    const body = formatContactBody({
      name: "Alex",
      email: "alex@example.com",
      topic: "Bug report",
      message: "Dropdown looked clipped.",
      diagnostics: "App: Finora v1.0\r\nPlatform: Android (Chrome)\r\nTheme: dark",
    });

    expect(body).toContain("App & device info (no financial data)");
    expect(body).toContain("• App: Finora v1.0");
    expect(body).toContain("• Platform: Android (Chrome)");
    expect(body).toContain("• Theme: dark");
    expect(body.endsWith("alex@example.com")).toBe(true);
  });

  it("builds a Gmail compose URL and copyable plain text draft", () => {
    const payload = {
      name: "Alex",
      email: "alex@example.com",
      topic: "Feature request",
      message: "Please add export filters.",
    };
    const gmailUrl = new URL(createGmailComposeUrl(payload));
    expect(gmailUrl.origin).toBe("https://mail.google.com");
    expect(gmailUrl.searchParams.get("su")).toBe("[Finora · Feature request] Please add export filters.");
    expect(gmailUrl.searchParams.get("body")).toContain("Please add export filters.");

    const plain = formatContactPlainText(payload);
    expect(plain).toContain("Subject: [Finora · Feature request] Please add export filters.");
    expect(plain).toContain("• Topic: Feature request");
    expect(plain).toContain("Please add export filters.");
  });
});
