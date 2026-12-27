import type { BackupContents, FinanceData, UserProfile, UserSettings } from "./types";

const FORMAT = "finora-encrypted-backup";
const VERSION = 1;
const KDF = "PBKDF2-SHA-256";
const CIPHER = "AES-256-GCM";
const ITERATIONS = 310_000;
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 1_000_000;
const MAX_CIPHERTEXT_BYTES = 25 * 1024 * 1024;
const MAX_BACKUP_FILE_BYTES = 36 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type BackupEnvelope = {
  format: typeof FORMAT;
  version: typeof VERSION;
  kdf: typeof KDF;
  iterations: number;
  cipher: typeof CIPHER;
  salt: string;
  iv: string;
  ciphertext: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isPositiveAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isNonNegativeAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isFinanceData(value: unknown): value is FinanceData {
  if (!isRecord(value) || typeof value.demo !== "boolean") return false;
  if (!Array.isArray(value.transactions) || !Array.isArray(value.budgets) ||
      !Array.isArray(value.goals) || !Array.isArray(value.bills)) return false;
  const transactionsValid = value.transactions.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) && isText(item.category) &&
    (item.type === "income" || item.type === "expense") && isPositiveAmount(item.amount) &&
    isDate(item.date) && isText(item.method) && isText(item.note));
  const budgetsValid = value.budgets.every((item: unknown) =>
    isRecord(item) && isText(item.category) && isPositiveAmount(item.limit));
  const goalsValid = value.goals.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) && isPositiveAmount(item.target) &&
    isNonNegativeAmount(item.saved) && isDate(item.due));
  const billsValid = value.bills.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) && isText(item.category) &&
    isPositiveAmount(item.amount) && isDate(item.due) && isText(item.frequency) &&
    typeof item.paid === "boolean" &&
    (item.paymentTransactionId === undefined || isText(item.paymentTransactionId)) &&
    (item.occurrences === undefined || Array.isArray(item.occurrences) && item.occurrences.every((occurrence: unknown) =>
      isRecord(occurrence) && isDate(occurrence.due) && typeof occurrence.paid === "boolean" &&
      (occurrence.paymentTransactionId === undefined || isText(occurrence.paymentTransactionId)))));
  return transactionsValid && budgetsValid && goalsValid && billsValid;
}

function isProfile(value: unknown): value is UserProfile | null {
  if (value === null) return true;
  if (!isRecord(value) || !isText(value.fullName) || !isText(value.email) || !isText(value.phone)) return false;
  if (value.photoDataUrl === undefined) return true;
  return isText(value.photoDataUrl) &&
    value.photoDataUrl.length <= 1_500_000 &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value.photoDataUrl);
}

function isSettings(value: unknown): value is UserSettings {
  return isRecord(value) &&
    (value.theme === "light" || value.theme === "dark") &&
    typeof value.billReminders === "boolean" &&
    typeof value.budgetAlerts === "boolean";
}

function isBackupContents(value: unknown): value is BackupContents {
  return isRecord(value) && isFinanceData(value.financeData) &&
    isProfile(value.profile) && isSettings(value.settings) &&
    Array.isArray(value.readNotificationIds) &&
    value.readNotificationIds.every((id: unknown) => isText(id) && id.length <= 500);
}

function cryptoApi(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure encryption is unavailable in this browser. Use an up-to-date browser over HTTPS.");
  }
  return globalThis.crypto;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function validateEnvelope(value: unknown): BackupEnvelope {
  if (!isRecord(value) || value.format !== FORMAT || value.version !== VERSION ||
      value.kdf !== KDF || value.cipher !== CIPHER ||
      typeof value.iterations !== "number" || !Number.isInteger(value.iterations) ||
      value.iterations < MIN_ITERATIONS || value.iterations > MAX_ITERATIONS ||
      !isText(value.salt) || !isText(value.iv) || !isText(value.ciphertext)) {
    throw new Error("This file is not a supported Finora encrypted backup.");
  }
  try {
    const salt = fromBase64(value.salt);
    const iv = fromBase64(value.iv);
    const ciphertext = fromBase64(value.ciphertext);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16 ||
        ciphertext.length > MAX_CIPHERTEXT_BYTES) {
      throw new Error("Invalid encrypted data size.");
    }
  } catch {
    throw new Error("This backup file is damaged or has an invalid format.");
  }
  return value as BackupEnvelope;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const crypto = cryptoApi();
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptBackup(contents: BackupContents, passphrase: string): Promise<string> {
  const crypto = cryptoApi();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const additionalData = encoder.encode(`${FORMAT}:${VERSION}`);
  const plaintext = encoder.encode(JSON.stringify({ version: VERSION, contents }));
  if (plaintext.byteLength + 16 > MAX_CIPHERTEXT_BYTES) {
    throw new Error("This data is too large to fit in a Finora backup file.");
  }
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key,
    plaintext,
  );
  const envelope: BackupEnvelope = {
    format: FORMAT,
    version: VERSION,
    kdf: KDF,
    iterations: ITERATIONS,
    cipher: CIPHER,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackup(fileContents: string, passphrase: string): Promise<BackupContents> {
  if (encoder.encode(fileContents).byteLength > MAX_BACKUP_FILE_BYTES) {
    throw new Error("This backup file is too large to restore.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fileContents);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  const envelope = validateEnvelope(parsed);
  const crypto = cryptoApi();
  const key = await deriveKey(passphrase, fromBase64(envelope.salt), envelope.iterations);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(envelope.iv), additionalData: encoder.encode(`${FORMAT}:${VERSION}`) },
      key,
      fromBase64(envelope.ciphertext),
    );
  } catch {
    throw new Error("Unable to decrypt this backup. Check the passphrase and make sure the file is unchanged.");
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(decoder.decode(plaintext));
  } catch {
    throw new Error("The decrypted backup contents are invalid.");
  }
  if (!isRecord(decoded) || decoded.version !== VERSION || !isBackupContents(decoded.contents)) {
    throw new Error("The decrypted backup contents are incomplete or unsupported.");
  }
  return decoded.contents;
}
