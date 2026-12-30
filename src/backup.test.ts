import { describe, expect, it } from "vitest";
import { decryptBackup, encryptBackup, validateBackupPassphrase } from "./backup";
import { buildTransactionsCsv } from "./accounts";
import { initialData } from "./data";
import type { BackupContents } from "./types";
import { createId, isValidPhotoDataUrl, timingSafeEqual } from "./validation";

const sampleContents: BackupContents = {
  financeData: initialData,
  profile: { fullName: "Test User", email: "test@example.com", phone: "+91 9876543210" },
  settings: { theme: "dark", billReminders: true, budgetAlerts: true },
  readNotificationIds: ["bill-1", "dismissed:bill-2"],
};

describe("encrypted backups", () => {
  it("encrypts and decrypts backup contents accurately", async () => {
    const passphrase = "a-strong-passphrase-2026";
    const serialized = await encryptBackup(sampleContents, passphrase);
    const parsed = JSON.parse(serialized) as { format: string; cipher: string; iterations: number };
    expect(parsed.format).toBe("finora-encrypted-backup");
    expect(parsed.cipher).toBe("AES-256-GCM");
    expect(parsed.iterations).toBeGreaterThanOrEqual(100_000);

    const restored = await decryptBackup(serialized, passphrase);
    expect(restored).toEqual(sampleContents);
  });

  it("rejects wrong passphrase", async () => {
    const serialized = await encryptBackup(sampleContents, "correct-horse-battery");
    await expect(decryptBackup(serialized, "wrong-passphrase-here")).rejects.toThrow(/Unable to decrypt/i);
  });

  it("rejects tampered ciphertext", async () => {
    const passphrase = "tamper-test-passphrase";
    const serialized = await encryptBackup(sampleContents, passphrase);
    const envelope = JSON.parse(serialized) as { ciphertext: string };
    const chars = envelope.ciphertext.split("");
    chars[0] = chars[0] === "A" ? "B" : "A";
    envelope.ciphertext = chars.join("");
    await expect(decryptBackup(JSON.stringify(envelope), passphrase)).rejects.toThrow(/Unable to decrypt|invalid/i);
  });

  it("rejects invalid JSON and unsupported envelopes", async () => {
    await expect(decryptBackup("{bad-json", "some-long-passphrase")).rejects.toThrow(/not valid JSON/i);
    await expect(decryptBackup(JSON.stringify({ format: "other", version: 1 }), "some-long-passphrase")).rejects.toThrow(/not a supported/i);
  });

  it("validates backup passphrases", () => {
    expect(validateBackupPassphrase("short")).toMatch(/at least 12/i);
    expect(validateBackupPassphrase("111111111111")).toMatch(/repeating/i);
    expect(validateBackupPassphrase("safe-passphrase-99")).toBeNull();
  });
});

describe("security helpers", () => {
  it("compares strings in constant time", () => {
    expect(timingSafeEqual("abc123", "abc123")).toBe(true);
    expect(timingSafeEqual("abc123", "abc124")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
  });

  it("validates photo data URLs strictly", () => {
    expect(isValidPhotoDataUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isValidPhotoDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isValidPhotoDataUrl("data:image/png;base64,not valid!!")).toBe(false);
    expect(isValidPhotoDataUrl(`data:image/png;base64,${"A".repeat(1_500_000)}`)).toBe(false);
  });

  it("creates unique IDs", () => {
    const a = createId();
    const b = createId();
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(a).not.toBe(b);
  });

  it("neutralizes CSV formula injection including leading whitespace and newlines", () => {
    const csv = buildTransactionsCsv([
      {
        id: "x1",
        name: "  =SUM(A1:A2)",
        category: "Other",
        type: "expense",
        amount: 100,
        date: "2026-12-01",
        method: "UPI",
        note: "\n+cmd|' /C calc'!A0",
      },
    ], []);
    expect(csv).toContain(`"'  =SUM(A1:A2)"`);
    expect(csv).toContain(`"'\n+cmd|' /C calc'!A0"`);
  });
});
