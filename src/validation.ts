import type { FinanceData, UserProfile, UserSettings } from "./types";

export const MAX_PHOTO_DATA_URL_LENGTH = 1_500_000;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isText(value: unknown): value is string {
  return typeof value === "string";
}

export function isPositiveAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function isNonNegativeAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidPhotoDataUrl(value: unknown): value is string {
  return isText(value)
    && value.length <= MAX_PHOTO_DATA_URL_LENGTH
    && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function isAccountType(value: unknown): boolean {
  return value === "savings" || value === "current" || value === "cash" || value === "credit" || value === "wallet";
}

export function isFinanceData(value: unknown): value is FinanceData {
  if (!isRecord(value) || typeof value.demo !== "boolean") return false;
  if (value.schemaVersion !== undefined && (typeof value.schemaVersion !== "number" || !Number.isInteger(value.schemaVersion) || value.schemaVersion < 1)) {
    return false;
  }
  if (!Array.isArray(value.transactions) || !Array.isArray(value.budgets) ||
      !Array.isArray(value.goals) || !Array.isArray(value.bills)) return false;

  const accountsValid = value.accounts === undefined || (Array.isArray(value.accounts) && value.accounts.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) && isText(item.bankName) &&
    isAccountType(item.type) && isText(item.lastFour) && isNonNegativeAmount(item.openingBalance) &&
    (item.creditLimit === undefined || isPositiveAmount(item.creditLimit)) &&
    isText(item.color) && (item.isDefault === undefined || typeof item.isDefault === "boolean")));

  const transactionsValid = value.transactions.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) && isText(item.category) &&
    (item.type === "income" || item.type === "expense" || item.type === "transfer") &&
    isPositiveAmount(item.amount) && isIsoDate(item.date) && isText(item.method) && isText(item.note) &&
    (item.accountId === undefined || isText(item.accountId)) &&
    (item.toAccountId === undefined || isText(item.toAccountId)) &&
    (item.referenceId === undefined || isText(item.referenceId)) &&
    (item.upiApp === undefined || isText(item.upiApp)));

  const budgetsValid = value.budgets.every((item: unknown) =>
    isRecord(item) && isText(item.category) && isPositiveAmount(item.limit));

  const goalsValid = value.goals.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) &&
    isPositiveAmount(item.target) && isNonNegativeAmount(item.saved) && isIsoDate(item.due));

  const billsValid = value.bills.every((item: unknown) =>
    isRecord(item) && isText(item.id) && isText(item.name) && isText(item.category) &&
    isPositiveAmount(item.amount) && isIsoDate(item.due) && isText(item.frequency) &&
    typeof item.paid === "boolean" &&
    (item.paymentTransactionId === undefined || isText(item.paymentTransactionId)) &&
    (item.occurrences === undefined || (Array.isArray(item.occurrences) && item.occurrences.every((occurrence: unknown) =>
      isRecord(occurrence) && isIsoDate(occurrence.due) && typeof occurrence.paid === "boolean" &&
      (occurrence.paymentTransactionId === undefined || isText(occurrence.paymentTransactionId))))));

  return accountsValid && transactionsValid && budgetsValid && goalsValid && billsValid;
}

export function isProfile(value: unknown): value is UserProfile | null {
  if (value === null) return true;
  if (!isRecord(value) || !isText(value.fullName) || !isText(value.email) || !isText(value.phone)) return false;
  if (value.photoDataUrl === undefined) return true;
  return isValidPhotoDataUrl(value.photoDataUrl);
}

export function isSettings(value: unknown): value is UserSettings {
  return isRecord(value)
    && (value.theme === "light" || value.theme === "dark")
    && typeof value.billReminders === "boolean"
    && typeof value.budgetAlerts === "boolean";
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function createId(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
