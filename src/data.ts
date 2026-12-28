import type { BackupContents, Bill, BillOccurrence, FinanceData, UserProfile, UserSettings } from "./types";

const FINANCE_KEY = "finora-finance-data";
const LEGACY_FINANCE_KEY = "paisa-finance-data";
const PROFILE_KEY = "finora-profile";
const SETTINGS_KEY = "finora-settings";
const READ_NOTIFICATIONS_KEY = "finora-read-notifications";
const ACCOUNTS_KEY = "finora-local-accounts";
const ACTIVE_ACCOUNT_KEY = "finora-active-account";

type LocalAccount = {
  email: string;
  pinSalt: string;
  pinHash: string;
};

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

async function derivePinHash(pin: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 150_000 }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}

async function matchesLocalAccountPin(account: LocalAccount, pin: string) {
  if (!/^[\da-f]{32}$/i.test(account.pinSalt)) return false;
  const saltBytes = account.pinSalt.match(/.{2}/g);
  if (!saltBytes || saltBytes.length !== 16) return false;
  const salt = new Uint8Array(saltBytes.map((byte) => Number.parseInt(byte, 16)));
  return (await derivePinHash(pin, salt)) === account.pinHash;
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
      && typeof item.pinHash === "string");
  } catch {
    return [];
  }
}

export function loadActiveAccount() {
  return localStorage.getItem(ACTIVE_ACCOUNT_KEY);
}

export function findLocalAccount(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  return loadLocalAccounts().some((account) => account.email === normalizedEmail);
}

export async function registerLocalAccount(email: string, pin: string, profile: UserProfile, useLegacyData = false) {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = loadLocalAccounts();
  if (accounts.some((account) => account.email === normalizedEmail)) {
    throw new Error("An account already exists for this email. Choose Existing user to log in.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const account: LocalAccount = {
    email: normalizedEmail,
    pinSalt: bytesToHex(salt),
    pinHash: await derivePinHash(pin, salt),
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
  const normalizedEmail = email.trim().toLowerCase();
  const account = loadLocalAccounts().find((item) => item.email === normalizedEmail);
  if (!account || !(await matchesLocalAccountPin(account, pin))) return false;
  localStorage.setItem(ACTIVE_ACCOUNT_KEY, normalizedEmail);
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

export function logoutLocalAccount() {
  localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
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
  demo: true,
  transactions: [
    { id: "t1", name: "Monthly salary", category: "Salary", type: "income", amount: 92000, date: day(1), method: "Bank transfer", note: "Acme Technologies" },
    { id: "t2", name: "Apartment rent", category: "Rent & housing", type: "expense", amount: 24000, date: day(2), method: "UPI", note: "Monthly rent" },
    { id: "t3", name: "Groceries", category: "Food & groceries", type: "expense", amount: 2840, date: day(2), method: "UPI", note: "Weekly shopping" },
    { id: "t4", name: "Freelance project", category: "Freelance", type: "income", amount: 18000, date: day(4), method: "Bank transfer", note: "Design project" },
    { id: "t5", name: "Electricity bill", category: "Utilities", type: "expense", amount: 1680, date: day(5), method: "UPI", note: "BESCOM" },
    { id: "t6", name: "Coffee & lunch", category: "Food & groceries", type: "expense", amount: 760, date: day(6), method: "Credit card", note: "Team lunch" },
    { id: "t7", name: "Metro card", category: "Transport", type: "expense", amount: 1200, date: day(7), method: "UPI", note: "" },
    { id: "t8", name: "Streaming", category: "Entertainment", type: "expense", amount: 649, date: day(9), method: "Credit card", note: "Monthly plan" },
    { id: "t9", name: "Pharmacy", category: "Healthcare", type: "expense", amount: 920, date: day(11), method: "Debit card", note: "" },
    { id: "t10", name: "Dinner", category: "Food & groceries", type: "expense", amount: 1450, date: day(13), method: "UPI", note: "Weekend" },
    { id: "t11", name: "Index fund dividend", category: "Investments", type: "income", amount: 3250, date: day(15), method: "Bank transfer", note: "" },
    { id: "t12", name: "Online course", category: "Education", type: "expense", amount: 2499, date: day(17), method: "Debit card", note: "" },
  ],
  budgets: [
    { category: "Food & groceries", limit: 12000 },
    { category: "Shopping", limit: 8000 },
    { category: "Transport", limit: 5000 },
    { category: "Entertainment", limit: 4000 },
    { category: "Utilities", limit: 6000 },
    { category: "Health & wellness", limit: 5000 },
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.getTime()) && localDateKey(parsed) === value;
}

function isPositiveAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isNonNegativeAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isFinanceData(value: unknown): value is FinanceData {
  if (!isRecord(value) || typeof value.demo !== "boolean" ||
      !Array.isArray(value.transactions) || !Array.isArray(value.budgets) ||
      !Array.isArray(value.goals) || !Array.isArray(value.bills)) return false;
  return value.transactions.every((item) =>
    isRecord(item) && typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.category === "string" && (item.type === "income" || item.type === "expense") &&
    isPositiveAmount(item.amount) && isDate(item.date) &&
    typeof item.method === "string" && typeof item.note === "string")
    && value.budgets.every((item) =>
      isRecord(item) && typeof item.category === "string" && isPositiveAmount(item.limit))
    && value.goals.every((item) =>
      isRecord(item) && typeof item.id === "string" && typeof item.name === "string" &&
      isPositiveAmount(item.target) && isNonNegativeAmount(item.saved) && isDate(item.due))
    && value.bills.every((item) =>
      isRecord(item) && typeof item.id === "string" && typeof item.name === "string" &&
      typeof item.category === "string" && isPositiveAmount(item.amount) &&
      isDate(item.due) && typeof item.frequency === "string" && typeof item.paid === "boolean" &&
      (item.paymentTransactionId === undefined || typeof item.paymentTransactionId === "string") &&
      (item.occurrences === undefined || Array.isArray(item.occurrences) && item.occurrences.every((occurrence) =>
        isRecord(occurrence) && isDate(occurrence.due) && typeof occurrence.paid === "boolean" &&
        (occurrence.paymentTransactionId === undefined || typeof occurrence.paymentTransactionId === "string"))));
}

export const categories = {
  expense: ["Food & groceries", "Shopping", "Transport", "Rent & housing", "Utilities", "Entertainment", "Healthcare", "Education", "Travel", "Insurance", "Personal", "Other"],
  income: ["Salary", "Freelance", "Business", "Investments", "Rental income", "Other income"],
};

export function loadData(): FinanceData {
  try {
    const saved = localStorage.getItem(accountStorageKey(FINANCE_KEY)) || localStorage.getItem(accountStorageKey(LEGACY_FINANCE_KEY));
    if (!saved) return initialData;
    const parsed: unknown = JSON.parse(saved);
    if (!isFinanceData(parsed)) return initialData;
    return parsed;
  } catch {
    return initialData;
  }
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
    const photoDataUrl = typeof profile.photoDataUrl === "string" && /^data:image\/(?:png|jpeg|webp);base64,/.test(profile.photoDataUrl)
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
