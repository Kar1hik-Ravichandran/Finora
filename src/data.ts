import type { BackupContents, Bill, BillOccurrence, FinanceData, UserProfile, UserSettings } from "./types";
import { isFinanceData, isValidPhotoDataUrl, timingSafeEqual } from "./validation";

const FINANCE_KEY = "finora-finance-data";
const LEGACY_FINANCE_KEY = "paisa-finance-data";
const CORRUPT_BACKUP_KEY = "finora-corrupt-backup";
const PROFILE_KEY = "finora-profile";
const SETTINGS_KEY = "finora-settings";
const READ_NOTIFICATIONS_KEY = "finora-read-notifications";
const ACCOUNTS_KEY = "finora-local-accounts";
const ACTIVE_ACCOUNT_KEY = "finora-active-account";
const AUTH_ATTEMPTS_KEY = "finora-auth-attempts";
const CURRENT_SCHEMA_VERSION = 1;
const FREE_AUTH_ATTEMPTS = 5;
const COOLDOWN_STEPS_MS = [5_000, 15_000, 30_000, 60_000];

export const FINANCE_STORAGE_KEYS = {
  FINANCE_KEY,
  LEGACY_FINANCE_KEY,
  PROFILE_KEY,
  SETTINGS_KEY,
  READ_NOTIFICATIONS_KEY,
  ACCOUNTS_KEY,
  ACTIVE_ACCOUNT_KEY,
} as const;

export const SECURITY_QUESTIONS = [
  "What is the name of your first school?",
  "What city were you born in?",
  "What was the name of your first pet?",
  "What is your favorite book or movie?",
  "What was your childhood nickname?",
] as const;

type LocalAccount = {
  email: string;
  pinSalt: string;
  pinHash: string;
  securityQuestion?: string;
  securitySalt?: string;
  securityHash?: string;
};

function normalizeSecurityAnswer(answer: string) {
  return answer.trim().replace(/\s+/g, " ").toLowerCase();
}

function accountStorageKey(key: string, email = loadActiveAccount()) {
  return email ? `${key}:${encodeURIComponent(email)}` : key;
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calendarDayDifference(from: string, to: string) {
  const fromTime = Date.parse(`${from}T00:00:00Z`);
  const toTime = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(fromTime) || Number.isNaN(toTime)) return 0;
  return Math.floor((toTime - fromTime) / 86400000);
}

export function getDaysOverdue(due: string, today = localDateKey()) {
  return Math.max(0, calendarDayDifference(due, today));
}

export function getDaysUntilDue(due: string, today = localDateKey()) {
  return Math.max(0, calendarDayDifference(today, due));
}

export function currentMonthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function getBillFrequencyMonths(frequency: string): number | null {
  if (frequency === "Monthly") return 1;
  if (frequency === "Quarterly") return 3;
  if (frequency === "Yearly") return 12;

  const customInterval = /^Every (\d+) months?$/i.exec(frequency);
  if (!customInterval) return null;
  const months = Number(customInterval[1]);
  return Number.isSafeInteger(months) && months > 0 ? months : null;
}

function billOccurrenceDate(baseDue: string, frequency: string, interval: number): string | null {
  const base = new Date(`${baseDue}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  if (interval === 0) return baseDue;

  if (frequency === "Weekly") {
    base.setDate(base.getDate() + interval * 7);
    return Number.isNaN(base.getTime()) ? null : localDateKey(base);
  }

  const monthStep = getBillFrequencyMonths(frequency);
  if (monthStep === null) return null;
  const targetMonth = new Date(base.getFullYear(), base.getMonth() + monthStep * interval, 1);
  if (Number.isNaN(targetMonth.getTime())) return null;
  const lastDay = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
  targetMonth.setDate(Math.min(base.getDate(), lastDay));
  return localDateKey(targetMonth);
}

export function getBillOccurrences(bill: Bill): BillOccurrence[] {
  const savedOccurrences = bill.occurrences ?? [{
    due: bill.due,
    paid: bill.paid,
    paymentTransactionId: bill.paymentTransactionId,
  }];
  const savedByDue = new Map(savedOccurrences.map((occurrence) => [occurrence.due, occurrence]));
  const historyByDue = new Map(savedOccurrences.filter((occurrence) => occurrence.paid).map((occurrence) => [occurrence.due, occurrence]));
  const overdueUnpaid = savedOccurrences
    .filter((occurrence) => occurrence.due < bill.due && !occurrence.paid)
    .sort((first, second) => first.due.localeCompare(second.due))[0];
  if (overdueUnpaid) {
    return [...historyByDue.values(), overdueUnpaid].sort((first, second) => first.due.localeCompare(second.due));
  }

  for (let interval = 0; ; interval += 1) {
    const due = billOccurrenceDate(bill.due, bill.frequency, interval);
    if (!due) break;
    const occurrence = savedByDue.get(due) ?? { due, paid: false };
    if (!occurrence.paid) {
      return [...historyByDue.values(), occurrence].sort((first, second) => first.due.localeCompare(second.due));
    }
    historyByDue.set(due, occurrence);
  }

  return [...historyByDue.values()].sort((first, second) => first.due.localeCompare(second.due));
}

type AuthAttemptState = { failures: number; lockedUntil: number };

function loadAuthAttempts(scope: string): AuthAttemptState {
  try {
    const raw = sessionStorage.getItem(`${AUTH_ATTEMPTS_KEY}:${scope}`);
    if (!raw) return { failures: 0, lockedUntil: 0 };
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed && typeof parsed === "object"
      && "failures" in parsed && typeof parsed.failures === "number"
      && "lockedUntil" in parsed && typeof parsed.lockedUntil === "number"
    ) {
      return { failures: parsed.failures, lockedUntil: parsed.lockedUntil };
    }
    return { failures: 0, lockedUntil: 0 };
  } catch {
    return { failures: 0, lockedUntil: 0 };
  }
}

function saveAuthAttempts(scope: string, state: AuthAttemptState) {
  try {
    if (state.failures === 0 && state.lockedUntil === 0) {
      sessionStorage.removeItem(`${AUTH_ATTEMPTS_KEY}:${scope}`);
    } else {
      sessionStorage.setItem(`${AUTH_ATTEMPTS_KEY}:${scope}`, JSON.stringify(state));
    }
  } catch {
    // Ignore storage unavailability for transient rate limiting.
  }
}

export function getAuthCooldownSeconds(scope: string): number {
  const state = loadAuthAttempts(scope);
  const remainingMs = state.lockedUntil - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

function recordAuthFailure(scope: string): number {
  const current = loadAuthAttempts(scope);
  const failures = current.failures + 1;
  let lockedUntil = 0;
  if (failures >= FREE_AUTH_ATTEMPTS) {
    const step = Math.min(COOLDOWN_STEPS_MS.length - 1, failures - FREE_AUTH_ATTEMPTS);
    lockedUntil = Date.now() + COOLDOWN_STEPS_MS[step];
  }
  saveAuthAttempts(scope, { failures, lockedUntil });
  return lockedUntil > 0 ? Math.ceil((lockedUntil - Date.now()) / 1000) : 0;
}

function clearAuthFailures(scope: string) {
  saveAuthAttempts(scope, { failures: 0, lockedUntil: 0 });
}

async function derivePinHash(pin: string, salt: Uint8Array) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure cryptography is unavailable in this browser. Open Finora over HTTPS or localhost.");
  }
  const key = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 150_000 }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}

async function matchesSaltedHash(saltHex: string, hashHex: string, secret: string) {
  if (!/^[\da-f]{32}$/i.test(saltHex)) return false;
  const saltBytes = saltHex.match(/.{2}/g);
  if (!saltBytes || saltBytes.length !== 16) return false;
  const salt = new Uint8Array(saltBytes.map((byte) => Number.parseInt(byte, 16)));
  return timingSafeEqual(await derivePinHash(secret, salt), hashHex);
}

async function matchesLocalAccountPin(account: LocalAccount, pin: string) {
  return matchesSaltedHash(account.pinSalt, account.pinHash, pin);
}

function loadLocalAccounts(): LocalAccount[] {
  try {
    const stored = localStorage.getItem(ACCOUNTS_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is LocalAccount =>
      item && typeof item === "object"
      && typeof item.email === "string"
      && typeof item.pinSalt === "string"
      && typeof item.pinHash === "string"
      && (item.securityQuestion === undefined || typeof item.securityQuestion === "string")
      && (item.securitySalt === undefined || typeof item.securitySalt === "string")
      && (item.securityHash === undefined || typeof item.securityHash === "string"));
  } catch {
    return [];
  }
}

export function loadActiveAccount() {
  try {
    return localStorage.getItem(ACTIVE_ACCOUNT_KEY);
  } catch {
    return null;
  }
}

export function findLocalAccount(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  return loadLocalAccounts().some((account) => account.email === normalizedEmail);
}

export async function registerLocalAccount(
  email: string,
  pin: string,
  profile: UserProfile,
  useLegacyData = false,
  security?: { question: string; answer: string },
) {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error("Your PIN must contain exactly four digits.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = loadLocalAccounts();
  if (accounts.some((account) => account.email === normalizedEmail)) {
    throw new Error("An account already exists for this email. Choose Existing user to log in.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const normalizedAnswer = security ? normalizeSecurityAnswer(security.answer) : "";
  const securityQuestion = security?.question.trim() ?? "";
  let securityFields: Pick<LocalAccount, "securityQuestion" | "securitySalt" | "securityHash"> = {};
  if (securityQuestion && normalizedAnswer) {
    const securitySalt = crypto.getRandomValues(new Uint8Array(16));
    securityFields = {
      securityQuestion,
      securitySalt: bytesToHex(securitySalt),
      securityHash: await derivePinHash(normalizedAnswer, securitySalt),
    };
  }
  const account: LocalAccount = {
    email: normalizedEmail,
    pinSalt: bytesToHex(salt),
    pinHash: await derivePinHash(pin, salt),
    ...securityFields,
  };
  const scopedKey = (key: string) => accountStorageKey(key, normalizedEmail);
  const updates: [string, string | null][] = useLegacyData
    ? [FINANCE_KEY, LEGACY_FINANCE_KEY, PROFILE_KEY, SETTINGS_KEY, READ_NOTIFICATIONS_KEY]
        .map((key) => [scopedKey(key), localStorage.getItem(key)] as [string, string | null])
        .filter(([, value]) => value !== null)
    : [
        [scopedKey(FINANCE_KEY), JSON.stringify(initialData)],
        [scopedKey(SETTINGS_KEY), JSON.stringify(defaultSettings)],
        [scopedKey(READ_NOTIFICATIONS_KEY), JSON.stringify([])],
      ];
  if (!localStorage.getItem(scopedKey(PROFILE_KEY))) {
    updates.push([scopedKey(PROFILE_KEY), JSON.stringify(profile)]);
  }
  updates.push(
    [ACCOUNTS_KEY, JSON.stringify([...accounts, account])],
    [ACTIVE_ACCOUNT_KEY, normalizedEmail],
  );
  const previous = updates.map(([key]) => [key, localStorage.getItem(key)] as const);
  try {
    for (const [key, value] of updates) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  } catch {
    let rollbackFailed = false;
    for (const [key, value] of previous) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        rollbackFailed = true;
      }
    }
    throw new Error(rollbackFailed
      ? "Could not create the account, and the browser could not roll back every change."
      : "Could not create the account because this browser could not save its workspace.");
  }
}

export async function authenticateLocalAccount(email: string, pin: string) {
  if (!/^\d{4}$/.test(pin)) return false;
  const normalizedEmail = email.trim().toLowerCase();
  const cooldownScope = `login:${normalizedEmail}`;
  const cooldown = getAuthCooldownSeconds(cooldownScope);
  if (cooldown > 0) {
    throw new Error(`Too many failed attempts. Please wait ${cooldown}s and try again.`);
  }
  const account = loadLocalAccounts().find((item) => item.email === normalizedEmail);
  if (!account || !(await matchesLocalAccountPin(account, pin))) {
    const waitSeconds = recordAuthFailure(cooldownScope);
    if (waitSeconds > 0) {
      throw new Error(`Too many failed attempts. Please wait ${waitSeconds}s and try again.`);
    }
    return false;
  }
  clearAuthFailures(cooldownScope);
  try {
    localStorage.setItem(ACTIVE_ACCOUNT_KEY, normalizedEmail);
  } catch {
    throw new Error("Could not save your session in this browser. Check storage permissions and try again.");
  }
  return true;
}

export async function updateLocalAccountPin(currentPin: string, nextPin: string) {
  if (!/^\d{4}$/.test(nextPin)) {
    throw new Error("The new PIN must contain exactly four digits.");
  }

  const activeEmail = loadActiveAccount();
  if (!activeEmail) return false;
  const accounts = loadLocalAccounts();
  const accountIndex = accounts.findIndex((account) => account.email === activeEmail);
  const account = accounts[accountIndex];
  if (!account || !(await matchesLocalAccountPin(account, currentPin))) return false;

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const updatedAccount = {
    ...account,
    pinSalt: bytesToHex(salt),
    pinHash: await derivePinHash(nextPin, salt),
  };
  accounts[accountIndex] = updatedAccount;
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    throw new Error("Could not save your new PIN in this browser. Check available storage and try again.");
  }
  return true;
}

export function getLocalAccountSecurityQuestion(email: string): string | null {
  const normalizedEmail = email.trim().toLowerCase();
  const account = loadLocalAccounts().find((item) => item.email === normalizedEmail);
  if (!account?.securityQuestion || !account.securitySalt || !account.securityHash) return null;
  return account.securityQuestion;
}

export function hasActiveAccountSecurityQuestion() {
  const activeEmail = loadActiveAccount();
  return activeEmail ? Boolean(getLocalAccountSecurityQuestion(activeEmail)) : false;
}

export async function resetLocalAccountPinWithSecurityAnswer(
  email: string,
  answer: string,
  nextPin: string,
): Promise<"updated" | "no_account" | "no_question" | "wrong_answer"> {
  if (!/^\d{4}$/.test(nextPin)) {
    throw new Error("The new PIN must contain exactly four digits.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const cooldownScope = `reset:${normalizedEmail}`;
  const cooldown = getAuthCooldownSeconds(cooldownScope);
  if (cooldown > 0) {
    throw new Error(`Too many failed attempts. Please wait ${cooldown}s and try again.`);
  }
  const accounts = loadLocalAccounts();
  const accountIndex = accounts.findIndex((item) => item.email === normalizedEmail);
  const account = accounts[accountIndex];
  if (!account) return "no_account";
  if (!account.securityQuestion || !account.securitySalt || !account.securityHash) return "no_question";

  const normalizedAnswer = normalizeSecurityAnswer(answer);
  if (!normalizedAnswer) {
    const waitSeconds = recordAuthFailure(cooldownScope);
    if (waitSeconds > 0) {
      throw new Error(`Too many failed attempts. Please wait ${waitSeconds}s and try again.`);
    }
    return "wrong_answer";
  }
  const matched = await matchesSaltedHash(account.securitySalt, account.securityHash, normalizedAnswer);
  if (!matched) {
    const waitSeconds = recordAuthFailure(cooldownScope);
    if (waitSeconds > 0) {
      throw new Error(`Too many failed attempts. Please wait ${waitSeconds}s and try again.`);
    }
    return "wrong_answer";
  }
  clearAuthFailures(cooldownScope);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  accounts[accountIndex] = {
    ...account,
    pinSalt: bytesToHex(salt),
    pinHash: await derivePinHash(nextPin, salt),
  };
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    throw new Error("Could not save your new PIN in this browser. Check available storage and try again.");
  }
  return "updated";
}

export async function setInitialSecurityQuestion(question: string, answer: string): Promise<boolean> {
  const cleanQuestion = question.trim();
  const normalizedAnswer = normalizeSecurityAnswer(answer);
  if (!cleanQuestion) throw new Error("Choose a security question.");
  if (normalizedAnswer.length < 2) throw new Error("Enter an answer with at least 2 characters.");

  const activeEmail = loadActiveAccount();
  if (!activeEmail) return false;
  const accounts = loadLocalAccounts();
  const accountIndex = accounts.findIndex((item) => item.email === activeEmail);
  const account = accounts[accountIndex];
  if (!account || account.securityQuestion) return false;

  const securitySalt = crypto.getRandomValues(new Uint8Array(16));
  accounts[accountIndex] = {
    ...account,
    securityQuestion: cleanQuestion,
    securitySalt: bytesToHex(securitySalt),
    securityHash: await derivePinHash(normalizedAnswer, securitySalt),
  };
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    throw new Error("Could not save your recovery question in this browser. Check available storage and try again.");
  }
  return true;
}

export async function updateLocalAccountSecurityQuestion(
  currentPin: string,
  question: string,
  answer: string,
): Promise<boolean> {
  const cleanQuestion = question.trim();
  const normalizedAnswer = normalizeSecurityAnswer(answer);
  if (!cleanQuestion) throw new Error("Choose a security question.");
  if (normalizedAnswer.length < 2) throw new Error("Enter an answer with at least 2 characters.");

  const activeEmail = loadActiveAccount();
  if (!activeEmail) return false;
  const accounts = loadLocalAccounts();
  const accountIndex = accounts.findIndex((item) => item.email === activeEmail);
  const account = accounts[accountIndex];
  if (!account || !(await matchesLocalAccountPin(account, currentPin))) return false;

  const securitySalt = crypto.getRandomValues(new Uint8Array(16));
  accounts[accountIndex] = {
    ...account,
    securityQuestion: cleanQuestion,
    securitySalt: bytesToHex(securitySalt),
    securityHash: await derivePinHash(normalizedAnswer, securitySalt),
  };
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    throw new Error("Could not save your recovery question in this browser. Check available storage and try again.");
  }
  return true;
}

export function logoutLocalAccount() {
  try {
    localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
  } catch {
    // Ignore storage removal errors during sign out.
  }
}

export function loadLegacyProfile(email: string) {
  if (!email.trim()) return null;
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return null;
    const profile = parsed as Partial<UserProfile>;
    if (typeof profile.fullName !== "string" || typeof profile.email !== "string") return null;
    if (loadActiveAccount() || findLocalAccount(profile.email)) return null;
    if (profile.email.trim().toLowerCase() !== email.trim().toLowerCase()) return null;
    return {
      fullName: profile.fullName,
      email: profile.email,
      phone: typeof profile.phone === "string" ? profile.phone : "",
      ...(typeof profile.photoDataUrl === "string" ? { photoDataUrl: profile.photoDataUrl } : {}),
    };
  } catch {
    return null;
  }
}

export const defaultSettings: UserSettings = {
  theme: "light",
  billReminders: true,
  budgetAlerts: true,
};

const today = new Date();
const day = (offset: number) => {
  const date = new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - offset));
  return localDateKey(date);
};
const nextDate = (offset: number) => {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return localDateKey(date);
};

export const initialData: FinanceData = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  demo: true,
  accounts: [
    { id: "acc-hdfc", name: "HDFC Savings", bankName: "HDFC Bank", type: "savings", lastFour: "4821", openingBalance: 45000, color: "navy", isDefault: true },
    { id: "acc-icici", name: "ICICI Credit Card", bankName: "ICICI Bank", type: "credit", lastFour: "9034", openingBalance: 0, creditLimit: 100000, color: "indigo" },
    { id: "acc-cash", name: "Cash Wallet", bankName: "Wallet", type: "cash", lastFour: "", openingBalance: 3500, color: "emerald" },
  ],
  transactions: [
    { id: "t1", name: "Monthly salary", category: "Salary", type: "income", amount: 92000, date: day(1), method: "Bank transfer", note: "Acme Technologies", accountId: "acc-hdfc", referenceId: "NEFT-2026-984120" },
    { id: "t2", name: "Apartment rent", category: "Rent & housing", type: "expense", amount: 24000, date: day(2), method: "UPI", upiApp: "GPay", note: "Monthly rent", accountId: "acc-hdfc", referenceId: "UPI-436120987654" },
    { id: "t3", name: "Groceries", category: "Food & groceries", type: "expense", amount: 2840, date: day(2), method: "UPI", upiApp: "PhonePe", note: "Weekly shopping", accountId: "acc-hdfc", referenceId: "UPI-436120981122" },
    { id: "t4", name: "Freelance project", category: "Freelance", type: "income", amount: 18000, date: day(4), method: "Bank transfer", note: "Design project", accountId: "acc-hdfc", referenceId: "IMPS-882341908" },
    { id: "t5", name: "Electricity bill", category: "Utilities", type: "expense", amount: 1680, date: day(5), method: "UPI", upiApp: "Paytm", note: "BESCOM", accountId: "acc-hdfc", referenceId: "UPI-435891002344" },
    { id: "t6", name: "Coffee & lunch", category: "Food & groceries", type: "expense", amount: 760, date: day(6), method: "Credit card", note: "Team lunch", accountId: "acc-icici", referenceId: "CC-9034-44182" },
    { id: "t7", name: "Metro card", category: "Transport", type: "expense", amount: 1200, date: day(7), method: "UPI", upiApp: "GPay", note: "", accountId: "acc-hdfc", referenceId: "UPI-435512349876" },
    { id: "t8", name: "Streaming", category: "Entertainment", type: "expense", amount: 649, date: day(9), method: "Credit card", note: "Monthly plan", accountId: "acc-icici", referenceId: "CC-9034-44019" },
    { id: "t9", name: "Pharmacy", category: "Healthcare", type: "expense", amount: 920, date: day(11), method: "Cash", note: "", accountId: "acc-cash" },
    { id: "t10", name: "Dinner", category: "Food & groceries", type: "expense", amount: 1450, date: day(13), method: "UPI", upiApp: "PhonePe", note: "Weekend", accountId: "acc-hdfc", referenceId: "UPI-434901238841" },
    { id: "t11", name: "Index fund dividend", category: "Investments", type: "income", amount: 3250, date: day(15), method: "Bank transfer", note: "", accountId: "acc-hdfc" },
    { id: "t12", name: "Online course", category: "Education", type: "expense", amount: 2499, date: day(17), method: "Credit card", note: "", accountId: "acc-icici", referenceId: "CC-9034-43812" },
  ],
  budgets: [
    { category: "Food & groceries", limit: 12000 },
    { category: "Shopping", limit: 8000 },
    { category: "Transport", limit: 5000 },
    { category: "Entertainment", limit: 4000 },
    { category: "Utilities", limit: 6000 },
    { category: "Healthcare", limit: 5000 },
  ],
  goals: [
    { id: "g1", name: "Emergency fund", target: 300000, saved: 184000, due: `${today.getFullYear()}-12-31` },
    { id: "g2", name: "Japan vacation", target: 150000, saved: 67200, due: `${today.getFullYear() + 1}-06-01` },
    { id: "g3", name: "New laptop", target: 120000, saved: 78000, due: `${today.getFullYear()}-10-15` },
  ],
  bills: [
    { id: "b1", name: "Home rent", category: "Housing", amount: 24000, due: nextDate(3), frequency: "Monthly", paid: false },
    { id: "b2", name: "Internet", category: "Utilities", amount: 999, due: nextDate(5), frequency: "Monthly", paid: false },
    { id: "b3", name: "Mobile plan", category: "Utilities", amount: 599, due: nextDate(8), frequency: "Monthly", paid: false },
    { id: "b4", name: "Health insurance", category: "Insurance", amount: 3200, due: nextDate(12), frequency: "Monthly", paid: false },
    { id: "b5", name: "Music subscription", category: "Entertainment", amount: 119, due: nextDate(15), frequency: "Monthly", paid: true },
  ],
};

export const categories = {
  expense: ["Food & groceries", "Shopping", "Transport", "Rent & housing", "Utilities", "Entertainment", "Healthcare", "Education", "Travel", "Insurance", "Loan / EMI", "Personal", "Other"],
  income: ["Salary", "Freelance", "Business", "Investments", "Rental income", "Other income"],
  transfer: ["Account transfer", "Credit card payment", "Cash withdrawal", "Cash deposit", "Wallet top-up"],
};

export const DEFAULT_UPI_APPS = ["GPay", "PhonePe", "Paytm", "BHIM", "Amazon Pay", "Cred UPI"] as const;

export function loadDataWithStatus(): { data: FinanceData; corruptBackupFound: boolean } {
  try {
    const saved = localStorage.getItem(accountStorageKey(FINANCE_KEY)) || localStorage.getItem(accountStorageKey(LEGACY_FINANCE_KEY));
    if (!saved) return { data: initialData, corruptBackupFound: false };
    const parsed: unknown = JSON.parse(saved);
    if (!isFinanceData(parsed)) {
      quarantineCorruptData(saved);
      return { data: initialData, corruptBackupFound: true };
    }
    return {
      data: parsed.schemaVersion ? parsed : { ...parsed, schemaVersion: CURRENT_SCHEMA_VERSION },
      corruptBackupFound: false,
    };
  } catch {
    try {
      const raw = localStorage.getItem(accountStorageKey(FINANCE_KEY)) || localStorage.getItem(accountStorageKey(LEGACY_FINANCE_KEY));
      if (raw) quarantineCorruptData(raw);
    } catch {
      // Storage unavailable.
    }
    return { data: initialData, corruptBackupFound: true };
  }
}

function quarantineCorruptData(raw: string) {
  try {
    const quarantineKey = accountStorageKey(CORRUPT_BACKUP_KEY);
    if (!localStorage.getItem(quarantineKey)) {
      localStorage.setItem(quarantineKey, raw);
    }
  } catch {
    // Ignore quota failure when attempting to preserve corrupt data.
  }
}

export function loadCorruptBackup(): string | null {
  try {
    return localStorage.getItem(accountStorageKey(CORRUPT_BACKUP_KEY));
  } catch {
    return null;
  }
}

export function clearCorruptBackup() {
  try {
    localStorage.removeItem(accountStorageKey(CORRUPT_BACKUP_KEY));
  } catch {
    // Ignore storage removal failure.
  }
}

export function loadData(): FinanceData {
  return loadDataWithStatus().data;
}

export function restoreLocalBackup(contents: BackupContents) {
  const updates: [string, string | null][] = [
    [accountStorageKey(FINANCE_KEY), JSON.stringify(contents.financeData)],
    [accountStorageKey(PROFILE_KEY), contents.profile ? JSON.stringify(contents.profile) : null],
    [accountStorageKey(SETTINGS_KEY), JSON.stringify(contents.settings)],
    [accountStorageKey(READ_NOTIFICATIONS_KEY), JSON.stringify(contents.readNotificationIds)],
    [accountStorageKey(LEGACY_FINANCE_KEY), null],
  ];
  const previous = updates.map(([key]) => [key, localStorage.getItem(key)] as const);

  try {
    for (const [key, value] of updates) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  } catch {
    let rollbackFailed = false;
    for (const [key, value] of previous) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        rollbackFailed = true;
      }
    }
    throw new Error(rollbackFailed
      ? "Restore failed, and this browser could not roll back every previous value."
      : "Restore failed because this browser could not save the backup.");
  }
}

export function saveData(data: FinanceData) {
  localStorage.setItem(accountStorageKey(FINANCE_KEY), JSON.stringify(data));
  localStorage.removeItem(accountStorageKey(LEGACY_FINANCE_KEY));
}

export function loadProfile(): UserProfile | null {
  try {
    const saved = localStorage.getItem(accountStorageKey(PROFILE_KEY));
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return null;
    const profile = parsed as Partial<UserProfile>;
    if (typeof profile.fullName !== "string" || typeof profile.email !== "string") return null;
    const photoDataUrl = isValidPhotoDataUrl(profile.photoDataUrl)
      ? profile.photoDataUrl
      : undefined;
    return {
      fullName: profile.fullName,
      email: profile.email,
      phone: typeof profile.phone === "string" ? profile.phone : "",
      ...(photoDataUrl ? { photoDataUrl } : {}),
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile: UserProfile) {
  localStorage.setItem(accountStorageKey(PROFILE_KEY), JSON.stringify(profile));
}

export function loadSettings(): UserSettings {
  try {
    const saved = localStorage.getItem(accountStorageKey(SETTINGS_KEY));
    if (!saved) return defaultSettings;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return defaultSettings;
    const settings = parsed as Partial<UserSettings>;
    return {
      theme: settings.theme === "dark" ? "dark" : "light",
      billReminders: settings.billReminders !== false,
      budgetAlerts: settings.budgetAlerts !== false,
    };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: UserSettings) {
  localStorage.setItem(accountStorageKey(SETTINGS_KEY), JSON.stringify(settings));
}

export function loadReadNotifications(): string[] {
  try {
    const saved = localStorage.getItem(accountStorageKey(READ_NOTIFICATIONS_KEY));
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string") ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReadNotifications(ids: string[]) {
  localStorage.setItem(accountStorageKey(READ_NOTIFICATIONS_KEY), JSON.stringify(ids));
}

export function formatMoney(amount: number, compact = false) {
  if (compact && Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(1)}L`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}
