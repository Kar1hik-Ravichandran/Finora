export type Transaction = {
  id: string;
  name: string;
  category: string;
  type: "income" | "expense";
  amount: number;
  date: string;
  method: string;
  note: string;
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
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  bills: Bill[];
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
  fontFamily: "system" | "segoe" | "arial" | "georgia";
  fontSize: "small" | "medium" | "large";
  billReminders: boolean;
  budgetAlerts: boolean;
};

export type BackupContents = {
  financeData: FinanceData;
  profile: UserProfile | null;
  settings: UserSettings;
  readNotificationIds: string[];
};

export type FinanceNotification = {
  id: string;
  title: string;
  description: string;
} & (
  | { kind: "love-letter" }
  | { kind?: "finance"; action: "Bills & subscriptions" | "Budgets" }
);
