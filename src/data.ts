import type { BackupContents, FinanceData, UserProfile, UserSettings } from "./types";

const FINANCE_KEY = "finora-finance-data";
const LEGACY_FINANCE_KEY = "paisa-finance-data";
const PROFILE_KEY = "finora-profile";
const SETTINGS_KEY = "finora-settings";
const READ_NOTIFICATIONS_KEY = "finora-read-notifications";

export const defaultSettings: UserSettings = {
  theme: "light",
  billReminders: true,
  budgetAlerts: true,
};

const today = new Date();
const day = (offset: number) => {
  const date = new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - offset));
  return date.toISOString().slice(0, 10);
};
const nextDate = (offset: number) => {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return date.toISOString().slice(0, 10);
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

export const categories = {
  expense: ["Food & groceries", "Shopping", "Transport", "Rent & housing", "Utilities", "Entertainment", "Healthcare", "Education", "Travel", "Insurance", "Personal", "Other"],
  income: ["Salary", "Freelance", "Business", "Investments", "Rental income", "Other income"],
};

export function loadData(): FinanceData {
  try {
    const saved = localStorage.getItem(FINANCE_KEY) || localStorage.getItem(LEGACY_FINANCE_KEY);
    if (!saved) return initialData;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return initialData;
    return { ...initialData, ...parsed, demo: (parsed as Partial<FinanceData>).demo === true };
  } catch {
    return initialData;
  }
}

export function restoreLocalBackup(contents: BackupContents) {
  const updates: [string, string | null][] = [
    [FINANCE_KEY, JSON.stringify(contents.financeData)],
    [PROFILE_KEY, contents.profile ? JSON.stringify(contents.profile) : null],
    [SETTINGS_KEY, JSON.stringify(contents.settings)],
    [READ_NOTIFICATIONS_KEY, JSON.stringify(contents.readNotificationIds)],
    [LEGACY_FINANCE_KEY, null],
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
  localStorage.setItem(FINANCE_KEY, JSON.stringify(data));
  localStorage.removeItem(LEGACY_FINANCE_KEY);
}

export function loadProfile(): UserProfile | null {
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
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
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function loadSettings(): UserSettings {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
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
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadReadNotifications(): string[] {
  try {
    const saved = localStorage.getItem(READ_NOTIFICATIONS_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string") ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReadNotifications(ids: string[]) {
  localStorage.setItem(READ_NOTIFICATIONS_KEY, JSON.stringify(ids));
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
