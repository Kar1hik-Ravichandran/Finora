import { describe, expect, it } from "vitest";
import {
  createContactMailto,
  createGmailComposeUrl,
  formatContactBody,
  formatContactPlainText,
  formatContactSubject,
} from "./contact";

describe("contact email draft", () => {
  it("keeps the subject clean without including message text", () => {
    expect(formatContactSubject("Bug report")).toBe("Finora — Bug report");
    expect(formatContactSubject("   ")).toBe("Finora — Inquiry");
  });

  it("encodes spaces, keeps plus signs literal, and formats a professional body", () => {
    const mailto = createContactMailto({
      name: "Karthik + Finora",
      email: "karthik+finora@example.com",
      topic: "Suggestion",
      message: "Line one\nLine two",
      sentAt: new Date(2026, 11, 30),
    });
    const parsed = new URL(mailto);

    expect(mailto).not.toContain("+");
    expect(parsed.searchParams.get("subject")).toBe("Finora — Suggestion");
    expect(parsed.searchParams.get("body")).toBe([
      "Dear Karthik,",
      "",
      "Line one",
      "Line two",
      "",
      "Sender Details",
      "Name: Karthik + Finora",
      "Email: karthik+finora@example.com",
      "Topic: Suggestion",
      "Date: 30 Dec 2026",
      "",
      "Kind regards,",
      "Karthik + Finora",
    ].join("\r\n"));
  });

  it("includes optional device information cleanly", () => {
    const body = formatContactBody({
      name: "Alex",
      email: "alex@example.com",
      topic: "Bug report",
      message: "Dropdown looked clipped.",
      diagnostics: "App: Finora v1.0\r\nPlatform: Android (Chrome)\r\nTheme: dark",
    });

    expect(body).toContain("Device Information");
    expect(body).toContain("App: Finora v1.0");
    expect(body).toContain("Platform: Android (Chrome)");
    expect(body).toContain("Theme: dark");
    expect(body.endsWith("Kind regards,\r\nAlex")).toBe(true);
  });

  it("builds a Gmail compose URL and copyable plain text draft without leaking message into subject", () => {
    const payload = {
      name: "Alex",
      email: "alex@example.com",
      topic: "Feature request",
      message: "Please add export filters.",
    };
    const gmailUrl = new URL(createGmailComposeUrl(payload));
    expect(gmailUrl.origin).toBe("https://mail.google.com");
    expect(gmailUrl.searchParams.get("su")).toBe("Finora — Feature request");
    expect(gmailUrl.searchParams.get("body")).toContain("Please add export filters.");

    const plain = formatContactPlainText(payload);
    expect(plain).toContain("Subject: Finora — Feature request");
    expect(plain).toContain("Topic: Feature request");
    expect(plain).toContain("Please add export filters.");
  });
});
