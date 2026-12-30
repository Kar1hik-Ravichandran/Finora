export type AccountType = "savings" | "current" | "cash" | "credit" | "wallet";

export type Account = {
  id: string;
  name: string;
  bankName: string;
  type: AccountType;
  lastFour: string;
  openingBalance: number;
  creditLimit?: number;
  color: string;
  isDefault?: boolean;
};

export type Transaction = {
  id: string;
  name: string;
  category: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  date: string;
  method: string;
  upiApp?: string;
  note: string;
  accountId?: string;
  toAccountId?: string;
  referenceId?: string;
};

export type Budget = {
  category: string;
  limit: number;
};

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  due: string;
};

export type Bill = {
  id: string;
  name: string;
  category: string;
  amount: number;
  due: string;
  frequency: string;
  paid: boolean;
  paymentTransactionId?: string;
  occurrences?: BillOccurrence[];
};

export type BillOccurrence = {
  due: string;
  paid: boolean;
  paymentTransactionId?: string;
};

export type FinanceData = {
  schemaVersion?: number;
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  bills: Bill[];
  accounts?: Account[];
  demo: boolean;
};

export type UserProfile = {
  fullName: string;
  email: string;
  phone: string;
  photoDataUrl?: string;
};

export type UserSettings = {
  theme: "light" | "dark";
  billReminders: boolean;
  budgetAlerts: boolean;
};

export type BackupContents = {
  financeData: FinanceData;
  profile: UserProfile | null;
  settings: UserSettings;
  readNotificationIds: string[];
};

export type NotificationSeverity = "critical" | "warning" | "info" | "special";

export type FinanceNotification = {
  id: string;
  title: string;
  description: string;
  severity?: NotificationSeverity;
  category?: "bill" | "budget" | "account" | "note";
} & (
  | { kind: "love-letter" }
  | { kind?: "finance"; action: "Bills & subscriptions" | "Budgets" | "Accounts" }
);
