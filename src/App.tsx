import { FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Bell, BellRing, BriefcaseBusiness,
  CalendarDays, Check, ChevronLeft, ChevronRight, CreditCard, Download, Eye, EyeOff, FileText, Filter, History,
  Goal, Heart, Info, Landmark, LayoutDashboard, LogOut, Mail, Menu, Moon, PartyPopper, Pencil, Plus, RotateCcw, Search, Settings,
  ShieldCheck, Sparkles, Sun, Target, Trash2, TrendingUp, Wallet, WifiOff, X, Zap,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  authenticateLocalAccount, categories, clearCorruptBackup, currentMonthKey, DEFAULT_UPI_APPS, defaultSettings, FINANCE_STORAGE_KEYS, findLocalAccount, formatDate, formatMoney, getBillFrequencyMonths, getBillOccurrences, getDaysOverdue, getDaysUntilDue, initialData,
  loadActiveAccount, loadCorruptBackup, loadData, loadDataWithStatus, loadLegacyProfile, loadProfile, loadReadNotifications, loadSettings,
  localDateKey, logoutLocalAccount, registerLocalAccount, restoreLocalBackup, saveData, saveProfile, saveReadNotifications, saveSettings, setInitialSecurityQuestion, updateLocalAccountPin, updateLocalAccountSecurityQuestion,
} from "./data";
import { decryptBackup, encryptBackup, validateBackupPassphrase } from "./backup";
import {
  ACCOUNT_TYPE_LABELS, buildTransactionsCsv, downloadBlob, downloadCsvFile, findAccountLabel, formatMaskedAccount,
  generateReferenceId, getAccountSummary, getDefaultAccountId, getTotalAccountTotals,
  isTransactionOnAccount,
} from "./accounts";
import { createId } from "./validation";
import { AboutPage } from "./components/AboutPage";
import { AccountDetail, AccountTypeIcon, AccountsOverview } from "./components/AccountsView";
import { AccountForm, TransactionReceiptModal } from "./components/AccountModals";
import { AuthScreen } from "./components/AuthScreen";
import { ContactPage } from "./components/ContactPage";
import { CustomSelect } from "./components/CustomSelect";
import { DISMISSED_NOTIFICATION_PREFIX, NotificationsPanel } from "./components/NotificationsPanel";
import { OverviewPage } from "./components/OverviewPage";
import { type PayBillDetails, PayBillModal } from "./components/PayBillModal";
import { UpgradedProfileForm, UpgradedSettingsForm } from "./components/ProfileSettingsModals";
import { WelcomeModal } from "./components/WelcomeModal";
import type { Account, BackupContents, Bill, BillOccurrence, Budget, FinanceData, FinanceNotification, Goal as SavingsGoal, Transaction, UserProfile, UserSettings } from "./types";

type Section = "Overview" | "Accounts" | "Account details" | "Transactions" | "Budgets" | "Goals" | "Completed goals" | "Bills & subscriptions" | "Bill history" | "Reports" | "About" | "Contact";
type Modal = "welcome" | "transaction" | "account" | "receipt" | "goal" | "bill" | "payBill" | "contribute" | "editSaved" | "budget" | "profile" | "settings" | "notifications" | "loveLetter" | "backupExport" | "backupRestore" | null;
type Period = "Week" | "Month" | "Quarter" | "Year";
type Confirmation = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  icon?: typeof Trash2;
};

const navItems: { title: Section; icon: typeof LayoutDashboard }[] = [
  { title: "Overview", icon: LayoutDashboard },
  { title: "Accounts", icon: Landmark },
  { title: "Transactions", icon: ArrowDownLeft },
  { title: "Budgets", icon: Wallet },
  { title: "Goals", icon: Target },
  { title: "Bills & subscriptions", icon: CalendarDays },
  { title: "Reports", icon: FileText },
  { title: "About", icon: Info },
  { title: "Contact", icon: Mail },
];
const colors = ["#7188ec", "#29b786", "#f3a64a", "#8c6ce3", "#e66d78", "#50a9bc", "#a9b879", "#b58b70"];
const openModalStack: string[] = [];

function BrandLogo() {
  return (
    <div className="brand">
      <div className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <path d="M11 28v-7m8 7V17m8 11V11" stroke="#17334A" strokeWidth="2.8" strokeLinecap="round" />
          <path d="m10 17 7-5 6 2 8-7m0 0h-5m5 0v5" stroke="#137A5B" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <span className="brand-wordmark">Finora<span className="brand-dot">.</span></span>
    </div>
  );
}

function App() {
  const [authenticatedEmail, setAuthenticatedEmail] = useState<string | null>(loadActiveAccount);
  const [todayKey, setTodayKey] = useState(localDateKey);
  const initialLoad = useMemo(() => loadDataWithStatus(), []);
  const [data, setData] = useState<FinanceData>(initialLoad.data);
  const [corruptBackupFound, setCorruptBackupFound] = useState(initialLoad.corruptBackupFound);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [profile, setProfile] = useState<UserProfile | null>(loadProfile);
  const [settings, setSettings] = useState<UserSettings>(loadSettings);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(loadReadNotifications);
  const [section, setSection] = useState<Section>("Overview");
  const [period, setPeriod] = useState<Period>("Month");
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [modal, setModal] = useState<Modal>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [accountTarget, setAccountTarget] = useState<Account | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<Transaction | null>(null);
  const [goalTarget, setGoalTarget] = useState<SavingsGoal | null>(null);
  const [goalCelebration, setGoalCelebration] = useState<{ goalId: string; key: number } | null>(null);
  const [billTarget, setBillTarget] = useState<Bill | null>(null);
  const [billPayTarget, setBillPayTarget] = useState<{ bill: Bill; due: string } | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [notice, setNotice] = useState("");
  const [undoAction, setUndoAction] = useState<(() => void) | null>(null);
  const [formError, setFormError] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const goalCelebrationKeyRef = useRef(0);
  const dark = settings.theme === "dark";
  const [searchOpen, setSearchOpen] = useState(false);

  const dismissNotice = () => {
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
      noticeTimeoutRef.current = null;
    }
    setNotice("");
    setUndoAction(null);
  };
  const showNotice = (message: string, onUndo?: () => void) => {
    if (noticeTimeoutRef.current !== null) window.clearTimeout(noticeTimeoutRef.current);
    setNotice(message);
    setUndoAction(() => onUndo ?? null);
    noticeTimeoutRef.current = window.setTimeout(() => {
      noticeTimeoutRef.current = null;
      setNotice("");
      setUndoAction(null);
    }, onUndo ? 7000 : 5000);
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", dark ? "#0b1120" : "#101b33");
  }, [dark]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (!event.key) return;
      const watchedPrefixes = Object.values(FINANCE_STORAGE_KEYS);
      if (!watchedPrefixes.some((prefix) => event.key === prefix || event.key?.startsWith(`${prefix}:`))) return;
      setAuthenticatedEmail(loadActiveAccount());
      const nextLoaded = loadDataWithStatus();
      setData(nextLoaded.data);
      setCorruptBackupFound(nextLoaded.corruptBackupFound);
      setProfile(loadProfile());
      setSettings(loadSettings());
      setReadNotificationIds(loadReadNotifications());
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => () => {
    if (noticeTimeoutRef.current !== null) window.clearTimeout(noticeTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (!goalCelebration) return;
    const timeoutId = window.setTimeout(() => {
      setGoalCelebration((current) => current?.key === goalCelebration.key ? null : current);
    }, 3000);
    return () => window.clearTimeout(timeoutId);
  }, [goalCelebration]);

  useEffect(() => {
    const splash = document.getElementById("startup-splash");
    if (!splash) return;
    if (document.documentElement.classList.contains("skip-startup-splash")) {
      splash.remove();
      return;
    }
    const timeoutId = window.setTimeout(() => {
      splash.classList.add("startup-splash-hidden");
      window.setTimeout(() => splash.remove(), 260);
    }, 500);
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    let timeoutId = 0;
    const scheduleDateRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 250);
      timeoutId = window.setTimeout(() => {
        setTodayKey(localDateKey());
        scheduleDateRefresh();
      }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    };
    scheduleDateRefresh();
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const accounts = data.accounts ?? [];
  const persist = (next: FinanceData, message = "Changes saved", onUndo?: () => void) => {
    const leavingDemo = data.demo;
    const sampleTxIds = new Set(initialData.transactions.map((item) => item.id));
    const sampleGoalIds = new Set(initialData.goals.map((item) => item.id));
    const sampleBillIds = new Set(initialData.bills.map((item) => item.id));
    const savedData = leavingDemo ? {
      ...next,
      schemaVersion: next.schemaVersion ?? 1,
      demo: false,
      accounts: next.accounts ?? data.accounts ?? [],
      transactions: next.transactions.filter((item) => !sampleTxIds.has(item.id) || !initialData.transactions.some((sample) => JSON.stringify(sample) === JSON.stringify(item))),
      budgets: next.budgets.filter((item) => !initialData.budgets.some((sample) => sample.category === item.category && sample.limit === item.limit && !next.transactions.some((tx) => tx.category === item.category && !sampleTxIds.has(tx.id)))),
      goals: next.goals.filter((item) => !sampleGoalIds.has(item.id) || !initialData.goals.some((sample) => JSON.stringify(sample) === JSON.stringify(item))),
      bills: next.bills.filter((item) => !sampleBillIds.has(item.id) || !initialData.bills.some((sample) => JSON.stringify(sample) === JSON.stringify(item))),
    } : { ...next, schemaVersion: next.schemaVersion ?? 1, demo: false };
    try {
      saveData(savedData);
      setData(savedData);
      showNotice(leavingDemo ? `${message}. Sample records cleared.` : message, onUndo);
      return true;
    } catch {
      showNotice("Unable to save changes in this browser");
      return false;
    }
  };

  const closeModal = () => {
    setModal(null);
    setGoalTarget(null);
    setBillTarget(null);
    setBillPayTarget(null);
    setAccountTarget(null);
    setReceiptTarget(null);
    setFormError("");
  };
  const askToConfirm = (title: string, message: string, confirmLabel: string, onConfirm: () => void) => {
    setConfirmation({ title, message, confirmLabel, onConfirm });
  };
  const handleProfileSave = (nextProfile: UserProfile) => {
    if (!nextProfile.fullName.trim()) {
      setFormError("Enter your name to continue.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextProfile.email.trim())) {
      setFormError("Enter a valid email address.");
      return;
    }
    if (authenticatedEmail && nextProfile.email.trim().toLowerCase() !== authenticatedEmail) {
      setFormError("The email address connected to this local account cannot be changed.");
      return;
    }
    try {
      const cleanProfile = { ...nextProfile, fullName: nextProfile.fullName.trim(), email: nextProfile.email.trim(), phone: nextProfile.phone.trim() };
      saveProfile(cleanProfile);
      setProfile(cleanProfile);
      setFormError("");
      showNotice(profile ? "Profile updated" : "Welcome to Finora");
      setModal(null);
    } catch {
      setFormError("Could not save your profile in this browser. Check available storage and try again.");
    }
  };
  const loadAccountWorkspace = () => {
    setAuthenticatedEmail(loadActiveAccount());
    setData(loadData());
    setProfile(loadProfile());
    setSettings(loadSettings());
    setReadNotificationIds(loadReadNotifications());
    setSection("Overview");
    setFormError("");
    setModal(null);
  };
  const handleAuth = async (
    mode: "new" | "existing",
    email: string,
    pin: string,
    fullName: string,
    confirmPin: string,
  ) => {
    const normalizedEmail = email.trim().toLowerCase();
    let isNewSetup = false;
    try {
      if (mode === "new") {
        if (!fullName.trim()) {
          setFormError("Enter your name to create an account.");
          return;
        }
        if (pin !== confirmPin) {
          setFormError("The PINs do not match.");
          return;
        }
        await registerLocalAccount(normalizedEmail, pin, { fullName: fullName.trim(), email: normalizedEmail, phone: "" });
        isNewSetup = true;
      } else if (findLocalAccount(normalizedEmail)) {
        if (!await authenticateLocalAccount(normalizedEmail, pin)) {
          setFormError("That email and PIN combination was not found.");
          return;
        }
      } else {
        const legacyProfile = loadLegacyProfile(normalizedEmail);
        if (!legacyProfile) {
          setFormError("No account was found for this email. Choose New user to create one.");
          return;
        }
        if (pin !== confirmPin) {
          setFormError("The PINs do not match.");
          return;
        }
        await registerLocalAccount(normalizedEmail, pin, legacyProfile, true);
        isNewSetup = true;
      }
      loadAccountWorkspace();
      if (isNewSetup) setModal("welcome");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not open this local account.");
    }
  };
  const handleWelcomeSave = async (question: string, answer: string) => {
    await setInitialSecurityQuestion(question, answer);
    setModal(null);
    showNotice("Welcome to Finora! Recovery question saved.");
  };
  const handleWelcomeSkip = () => {
    setModal(null);
    showNotice("Welcome to Finora! You can add a recovery question anytime in Settings → Security.");
  };
  const handleSecurityQuestionUpdate = async (currentPin: string, question: string, answer: string) => {
    const updated = await updateLocalAccountSecurityQuestion(currentPin, question, answer);
    if (updated) showNotice("Recovery security question saved");
    return updated;
  };
  const handleLogout = () => {
    logoutLocalAccount();
    setAuthenticatedEmail(null);
    setData(initialData);
    setProfile(null);
    setSettings(defaultSettings);
    setReadNotificationIds([]);
    setSection("Overview");
    setFormError("");
    dismissNotice();
  };
  const handleSettingsSave = (nextSettings: UserSettings) => {
    try {
      saveSettings(nextSettings);
      setSettings(nextSettings);
      setFormError("");
      showNotice("Settings saved");
      setModal(null);
    } catch {
      setFormError("Could not save your settings in this browser. Check available storage and try again.");
    }
  };
  const handlePinChange = async (currentPin: string, nextPin: string) => {
    const updated = await updateLocalAccountPin(currentPin, nextPin);
    if (updated) showNotice("4-digit PIN updated");
    return updated;
  };
  const handleBackupRestore = (contents: BackupContents) => {
    const activeEmail = authenticatedEmail?.trim().toLowerCase();
    const backupEmail = contents.profile?.email.trim().toLowerCase();
    const mismatchNote = activeEmail && backupEmail && activeEmail !== backupEmail
      ? ` Note: this backup belongs to ${contents.profile?.email}, which differs from your active account (${authenticatedEmail}).`
      : "";
    setConfirmation({
      title: "Replace local data with this backup?",
      message: `This replaces the finance records, profile, preferences, and notification state saved in this browser.${mismatchNote} You cannot undo this unless you have another backup.`,
      confirmLabel: "Restore backup",
      icon: ShieldCheck,
      onConfirm: () => {
        try {
          restoreLocalBackup(contents);
          setData(contents.financeData);
          setCorruptBackupFound(false);
          setProfile(contents.profile);
          setSettings(contents.settings);
          setReadNotificationIds(contents.readNotificationIds);
          setModal(null);
          setFormError("");
          showNotice("Backup restored successfully");
        } catch (error) {
          showNotice(error instanceof Error ? error.message : "Could not restore this backup.");
        }
      },
    });
  };
  const clearFinancialData = () => askToConfirm(
    "Clear financial data?",
    "This permanently removes all accounts, transactions, budgets, goals, and bills saved in this browser. Your profile and settings will be kept.",
    "Clear financial data",
    () => {
      const emptyData: FinanceData = { ...initialData, accounts: [], transactions: [], budgets: [], goals: [], bills: [], demo: false };
      try {
        saveData(emptyData);
      } catch {
        setFormError("Could not clear financial data in this browser. Check available storage and try again.");
        return;
      }
      setData(emptyData);
      setModal(null);
      setFormError("");
      try {
        saveReadNotifications([]);
        setReadNotificationIds([]);
        showNotice("Financial data cleared");
      } catch {
        showNotice("Financial data cleared, but notification history could not be reset");
      }
    },
  );
  const persistNotificationIds = (nextIds: string[], message?: string) => {
    // Prune stale IDs for past months and deleted bills while keeping current alerts safe.
    const activeIds = new Set(notifications.map((item) => item.id));
    const pruned = [...new Set(nextIds)].filter((entry) => {
      const rawId = entry.startsWith(DISMISSED_NOTIFICATION_PREFIX)
        ? entry.slice(DISMISSED_NOTIFICATION_PREFIX.length)
        : entry;
      if (activeIds.has(rawId)) return true;
      // Preserve IDs if the user simply toggled bill/budget alerts off temporarily.
      if (!settings.billReminders && rawId.startsWith("bill-")) return true;
      if (!settings.budgetAlerts && (rawId.startsWith("budget-") || rawId.startsWith("card-limit-"))) return true;
      return false;
    });
    try {
      saveReadNotifications(pruned);
      setReadNotificationIds(pruned);
      if (message) showNotice(message);
    } catch {
      showNotice("Could not save notification status");
    }
  };
  const markNotificationRead = (id: string) => {
    persistNotificationIds([...readNotificationIds, id]);
  };
  const toggleNotificationRead = (id: string) => {
    const isRead = readNotificationIds.includes(id);
    const updated = isRead
      ? readNotificationIds.filter((item) => item !== id && item !== `${DISMISSED_NOTIFICATION_PREFIX}${id}`)
      : [...readNotificationIds, id];
    persistNotificationIds(updated);
  };
  const dismissNotification = (id: string) => {
    persistNotificationIds(
      [...readNotificationIds, id, `${DISMISSED_NOTIFICATION_PREFIX}${id}`],
      "Notification dismissed",
    );
  };
  const clearReadNotifications = () => {
    const stored = new Set(readNotificationIds);
    const toDismiss = notifications
      .filter((item) => stored.has(item.id) && !stored.has(`${DISMISSED_NOTIFICATION_PREFIX}${item.id}`))
      .map((item) => `${DISMISSED_NOTIFICATION_PREFIX}${item.id}`);
    if (!toDismiss.length) return;
    persistNotificationIds([...readNotificationIds, ...toDismiss], "Read notifications cleared");
  };
  const markAllNotificationsRead = () => {
    persistNotificationIds(
      [...readNotificationIds, ...notifications.map((item) => item.id)],
      "Notifications marked as read",
    );
  };

  const monthKey = currentMonthKey();
  const monthTransactions = data.transactions.filter((transaction) => transaction.date.startsWith(monthKey));
  const income = monthTransactions.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
  const expenses = monthTransactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
  const balance = accounts.length
    ? getTotalAccountTotals(accounts, data.transactions).netBalance
    : data.transactions.reduce((sum, item) => sum + (item.type === "income" ? item.amount : item.type === "expense" ? -item.amount : 0), 0);
  const saved = data.goals.reduce((sum, goal) => sum + goal.saved, 0);
  const budgetTotal = data.budgets.reduce((sum, budget) => sum + budget.limit, 0);
  const budgetSpend = data.budgets.reduce((sum, budget) => sum + monthTransactions
    .filter((item) => item.type === "expense" && item.category === budget.category)
    .reduce((subtotal, item) => subtotal + item.amount, 0), 0);

  const notifications = useMemo<FinanceNotification[]>(() => {
    const items: FinanceNotification[] = [];
    if (settings.billReminders) {
      data.bills.forEach((bill) => getBillOccurrences(bill).filter((occurrence) => !occurrence.paid).forEach((occurrence) => {
        const overdueDays = getDaysOverdue(occurrence.due, todayKey);
        const upcomingDays = getDaysUntilDue(occurrence.due, todayKey);
        const isOverdue = overdueDays > 0;
        if (isOverdue || upcomingDays <= 7) {
          const severity = isOverdue ? "critical" : upcomingDays === 0 ? "warning" : "info";
          const description = isOverdue
            ? `Overdue by ${overdueDays} day${overdueDays === 1 ? "" : "s"} · ${formatMoney(bill.amount)}`
            : upcomingDays === 0
              ? `Due today · ${formatMoney(bill.amount)}`
              : `Due in ${upcomingDays} day${upcomingDays === 1 ? "" : "s"} · ${formatMoney(bill.amount)}`;
          items.push({
            id: `bill-${bill.id}-${occurrence.due}`,
            title: bill.name,
            description,
            severity,
            category: "bill",
            action: "Bills & subscriptions",
          });
        }
      }));
    }
    if (settings.budgetAlerts) {
      data.budgets.forEach((budget) => {
        const spent = data.transactions.filter((item) => item.type === "expense" && item.category === budget.category && item.date.startsWith(monthKey)).reduce((sum, item) => sum + item.amount, 0);
        const ratio = spent / budget.limit;
        const level = ratio >= 1 ? 100 : ratio >= 0.9 ? 90 : ratio >= 0.75 ? 75 : 0;
        if (level) {
          const severity = level === 100 ? "critical" : level === 90 ? "warning" : "info";
          items.push({
            id: `budget-${monthKey}-${budget.category}-${level}`,
            title: `${budget.category} budget at ${level}%`,
            description: `${formatMoney(spent)} spent of ${formatMoney(budget.limit)} this month`,
            severity,
            category: "budget",
            action: "Budgets",
          });
        }
      });
      accounts.filter((acc) => acc.type === "credit" && acc.creditLimit).forEach((acc) => {
        const summary = getAccountSummary(acc, data.transactions);
        const ratio = Math.max(0, summary.balance) / acc.creditLimit!;
        if (ratio >= 0.8) {
          const pct = Math.round(ratio * 100);
          items.push({
            id: `card-limit-${monthKey}-${acc.id}-${pct >= 95 ? 95 : 80}`,
            title: `${acc.name} at ${pct}% limit`,
            description: `${formatMoney(summary.balance)} used of ${formatMoney(acc.creditLimit!)}`,
            severity: pct >= 95 ? "critical" : "warning",
            category: "account",
            action: "Accounts",
          });
        }
      });
    }
    if (profile?.fullName.trim().replace(/\s+/g, " ").toLowerCase() === "siamala karthik") {
      items.push({
        id: "karthik-love-letter",
        title: "Karthik - Love letter ❤️",
        description: "A little note, written just for you.",
        severity: "special",
        category: "note",
        kind: "love-letter",
      });
    }
    const rank: Record<string, number> = { critical: 0, warning: 1, info: 2, special: 3 };
    return items.sort((a, b) => {
      const diff = (rank[a.severity ?? "info"] ?? 2) - (rank[b.severity ?? "info"] ?? 2);
      return diff !== 0 ? diff : a.title.localeCompare(b.title);
    });
  }, [accounts, data.bills, data.budgets, data.transactions, monthKey, profile?.fullName, settings, todayKey]);

  const categoryData = useMemo(() => {
    const groups = monthTransactions.filter((item) => item.type === "expense").reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] || 0) + item.amount;
      return acc;
    }, {});
    return Object.entries(groups).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [monthTransactions]);

  const chartData = useMemo(() => {
    const referenceDate = new Date(`${todayKey}T00:00:00`);
    const rows: { label: string; income: number; expenses: number }[] = [];
    if (period === "Week") {
      for (let i = 6; i >= 0; i--) {
        const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - i);
        const key = localDateKey(date);
        const values = data.transactions.filter((item) => item.date === key);
        rows.push({ label: new Intl.DateTimeFormat("en", { weekday: "short" }).format(date), income: values.filter((x) => x.type === "income").reduce((s, x) => s + x.amount, 0), expenses: values.filter((x) => x.type === "expense").reduce((s, x) => s + x.amount, 0) });
      }
    } else {
      const count = period === "Year" ? 12 : period === "Quarter" ? 3 : 6;
      for (let i = count - 1; i >= 0; i--) {
        const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const values = data.transactions.filter((item) => item.date.startsWith(key));
        rows.push({ label: new Intl.DateTimeFormat("en", { month: "short", ...(period === "Year" ? { year: "2-digit" as const } : {}) }).format(date), income: values.filter((x) => x.type === "income").reduce((s, x) => s + x.amount, 0), expenses: values.filter((x) => x.type === "expense").reduce((s, x) => s + x.amount, 0) });
      }
    }
    return rows;
  }, [data.transactions, period, todayKey]);

  const upiAppOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const app of DEFAULT_UPI_APPS) {
      seen.add(app.toLowerCase());
      list.push(app);
    }
    for (const item of data.transactions) {
      const app = item.upiApp?.trim();
      if (app && !seen.has(app.toLowerCase())) {
        seen.add(app.toLowerCase());
        list.push(app);
      }
    }
    return list;
  }, [data.transactions]);

  const filteredTransactions = data.transactions.filter((item) => {
    const accountLabel = findAccountLabel(item.accountId, accounts);
    const toAccountLabel = item.toAccountId ? findAccountLabel(item.toAccountId, accounts) : "";
    const matchQuery = `${item.name} ${item.category} ${item.method} ${item.upiApp ?? ""} ${item.note} ${item.amount} ${item.date} ${item.referenceId ?? ""} ${accountLabel} ${toAccountLabel}`.toLowerCase().includes(query.toLowerCase());
    const matchType = filterType === "All" || item.type === filterType.toLowerCase();
    return matchQuery && matchType;
  }).sort((a, b) => b.date.localeCompare(a.date));

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];

    const sections = navItems
      .filter(({ title }) => title.toLowerCase().includes(normalized))
      .map(({ title }) => ({ kind: "Section", title, detail: "Open page", section: title, accountId: undefined as string | undefined }));
    const accountMatches = accounts
      .filter((item) => `${item.name} ${item.bankName} ${item.lastFour} ${ACCOUNT_TYPE_LABELS[item.type]}`.toLowerCase().includes(normalized))
      .slice(0, 4)
      .map((item) => ({ kind: "Account", title: item.name, detail: `${formatMaskedAccount(item)} · ${formatMoney(getAccountSummary(item, data.transactions).balance)}`, section: "Account details" as Section, accountId: item.id }));
    const transactions = data.transactions
      .filter((item) => `${item.name} ${item.category} ${item.method} ${item.upiApp ?? ""} ${item.note} ${item.amount} ${item.date} ${item.referenceId ?? ""}`.toLowerCase().includes(normalized))
      .slice(0, 5)
      .map((item) => ({ kind: "Transaction", title: item.name, detail: `${item.category} · ${formatMoney(item.amount)}`, section: "Transactions" as Section, accountId: undefined as string | undefined }));
    const budgets = data.budgets
      .filter((item) => item.category.toLowerCase().includes(normalized))
      .map((item) => ({ kind: "Budget", title: item.category, detail: `Monthly limit · ${formatMoney(item.limit)}`, section: "Budgets" as Section, accountId: undefined as string | undefined }));
    const goals = data.goals
      .filter((item) => item.name.toLowerCase().includes(normalized))
      .map((item) => ({ kind: "Goal", title: item.name, detail: `${formatMoney(item.saved)} of ${formatMoney(item.target)}`, section: "Goals" as Section, accountId: undefined as string | undefined }));
    const bills = data.bills
      .filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(normalized))
      .map((item) => ({ kind: "Bill", title: item.name, detail: `${item.category} · ${formatMoney(item.amount)}`, section: "Bills & subscriptions" as Section, accountId: undefined as string | undefined }));

    return [...sections, ...accountMatches, ...transactions, ...budgets, ...goals, ...bills].slice(0, 8);
  }, [query, accounts, data.transactions, data.budgets, data.goals, data.bills]);

  const changeSection = (next: Section) => {
    setSection(next);
    setMobileNav(false);
  };
  const openModal = (next: Modal) => {
    setFormError("");
    setModal(next);
  };
  const openNewBill = () => {
    setBillTarget(null);
    openModal("bill");
  };
  const openEditBill = (bill: Bill) => {
    setBillTarget(bill);
    openModal("bill");
  };
  const activateNotification = (item: FinanceNotification) => {
    markNotificationRead(item.id);
    if (item.kind === "love-letter") {
      setModal("loveLetter");
      return;
    }
    setModal(null);
    changeSection(item.action);
  };
  const openAccountDetail = (accountId: string) => {
    setSelectedAccountId(accountId);
    changeSection("Account details");
  };
  const openNewAccount = () => {
    setAccountTarget(null);
    openModal("account");
  };
  const openEditAccount = (account: Account) => {
    setAccountTarget(account);
    openModal("account");
  };
  const openTransactionReceipt = (transaction: Transaction) => {
    setReceiptTarget(transaction);
    openModal("receipt");
  };
  const saveAccount = (account: Account) => {
    const existing = accounts.some((item) => item.id === account.id);
    const updatedBase = existing
      ? accounts.map((item) => item.id === account.id ? account : item)
      : [...accounts, account];
    const nextAccounts = account.isDefault
      ? updatedBase.map((item) => ({ ...item, isDefault: item.id === account.id }))
      : updatedBase;
    if (!persist({ ...data, accounts: nextAccounts }, existing ? "Account updated" : "Account added")) {
      setFormError("Unable to save this account in browser storage.");
      return;
    }
    setFormError("");
    setAccountTarget(null);
    setModal(null);
  };
  const deleteAccount = (account: Account) => {
    askToConfirm(
      "Delete this account?",
      `“${account.name}” will be removed. Its recorded transactions will be kept as unassigned so your financial history stays intact.`,
      "Delete account",
      () => {
        const nextAccounts = accounts.filter((item) => item.id !== account.id);
        const nextTransactions = data.transactions.map((item) => {
          if (item.accountId !== account.id && item.toAccountId !== account.id) return item;
          return {
            ...item,
            ...(item.accountId === account.id ? { accountId: undefined } : {}),
            ...(item.toAccountId === account.id ? { toAccountId: undefined } : {}),
          };
        });
        if (persist({ ...data, accounts: nextAccounts, transactions: nextTransactions }, "Account removed")) {
          if (selectedAccountId === account.id) {
            setSelectedAccountId(null);
            setSection("Accounts");
          }
        }
      },
    );
  };
  const openNewTransaction = (type?: "income" | "expense" | "transfer", accountId?: string) => {
    setFormError("");
    const txType = type ?? "expense";
    const resolvedAccountId = accountId ?? getDefaultAccountId(accounts);
    const otherAccountId = txType === "transfer" ? accounts.find((item) => item.id !== resolvedAccountId)?.id : undefined;
    setEditing({
      id: "",
      name: "",
      category: txType === "income" ? "Salary" : txType === "transfer" ? "Account transfer" : "Food & groceries",
      type: txType,
      amount: 0,
      date: localDateKey(),
      method: txType === "transfer" ? "Bank transfer" : "UPI",
      note: "",
      accountId: resolvedAccountId,
      toAccountId: otherAccountId,
    } satisfies Transaction);
    setModal("transaction");
  };
  const saveTransaction = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const txType = String(values.get("type")) as Transaction["type"];
    const date = String(values.get("date"));
    const accountId = String(values.get("accountId") ?? "").trim() || undefined;
    const toAccountId = txType === "transfer" ? (String(values.get("toAccountId") ?? "").trim() || undefined) : undefined;
    const method = String(values.get("method"));
    const selectedUpiApp = String(values.get("upiApp") ?? "").trim();
    const customUpiApp = String(values.get("customUpiApp") ?? "").trim();
    const upiApp = method === "UPI"
      ? (selectedUpiApp === "__other__" ? customUpiApp : selectedUpiApp) || undefined
      : undefined;
    const referenceInput = String(values.get("referenceId") ?? "").trim();
    const transaction: Transaction = {
      id: editing?.id || createId(),
      name: String(values.get("name")).trim(),
      category: String(values.get("category")),
      type: txType,
      amount: Number(values.get("amount")),
      date,
      method,
      ...(upiApp ? { upiApp } : {}),
      note: String(values.get("note")).trim(),
      ...(accountId ? { accountId } : {}),
      ...(toAccountId ? { toAccountId } : {}),
      referenceId: referenceInput || editing?.referenceId || generateReferenceId(date),
    };
    if (!transaction.name || !Number.isFinite(transaction.amount) || transaction.amount <= 0 || !transaction.date) {
      setFormError("Enter a name, a positive amount, and a date.");
      return;
    }
    if (txType === "transfer") {
      if (!transaction.accountId || !transaction.toAccountId) {
        setFormError("Choose both source and destination accounts for a transfer.");
        return;
      }
      if (transaction.accountId === transaction.toAccountId) {
        setFormError("Source and destination accounts must be different.");
        return;
      }
    }
    const transactions = editing?.id
      ? data.transactions.map((item) => item.id === transaction.id ? transaction : item)
      : [transaction, ...data.transactions];
    if (!persist({ ...data, transactions }, editing?.id ? "Transaction updated" : txType === "transfer" ? "Transfer recorded" : "Transaction added")) return;
    setFormError("");
    setModal(null);
    setEditing(null);
  };

  const saveGoal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const goal: SavingsGoal = {
      id: goalTarget?.id || createId(),
      name: String(values.get("name")).trim(),
      target: Number(values.get("target")),
      saved: goalTarget?.saved || 0,
      due: String(values.get("due")),
    };
    if (!goal.name || !Number.isFinite(goal.target) || goal.target <= 0) {
      setFormError("Enter a goal name and a positive target amount.");
      return;
    }
    const goals = goalTarget ? data.goals.map((item) => item.id === goal.id ? goal : item) : [...data.goals, goal];
    const reachedGoal = Boolean(goalTarget && goalTarget.saved < goalTarget.target && goal.saved >= goal.target);
    const savedSuccessfully = persist({ ...data, goals }, reachedGoal ? "Goal reached!" : goalTarget ? "Goal updated" : "Goal created");
    if (!savedSuccessfully) return;
    if (reachedGoal) {
      setGoalCelebration({ goalId: goal.id, key: ++goalCelebrationKeyRef.current });
    }
    if (goal.saved < goal.target) setSection("Goals");
    setFormError("");
    setModal(null);
    setGoalTarget(null);
  };

  const saveBill = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const due = String(values.get("due"));
    const selectedFrequency = String(values.get("frequency"));
    const customMonths = Number(values.get("customMonths"));
    const frequency = selectedFrequency === "Custom" ? `Every ${customMonths} month${customMonths === 1 ? "" : "s"}` : selectedFrequency;
    if (selectedFrequency === "Custom" && (!Number.isSafeInteger(customMonths) || customMonths < 1)) {
      setFormError("Enter a whole number of months greater than zero.");
      return;
    }
    const scheduleChanged = Boolean(billTarget && (billTarget.due !== due || billTarget.frequency !== frequency));
    const occurrences = billTarget
      ? scheduleChanged
        ? getBillOccurrences(billTarget).filter((occurrence) => occurrence.due < localDateKey() || occurrence.paid)
        : billTarget.occurrences
      : undefined;
    const bill: Bill = {
      id: billTarget?.id || createId(),
      name: String(values.get("name")).trim(),
      category: String(values.get("category")),
      amount: Number(values.get("amount")),
      due,
      frequency,
      paid: scheduleChanged ? false : billTarget?.paid || false,
      paymentTransactionId: scheduleChanged ? undefined : billTarget?.paymentTransactionId,
      occurrences,
    };
    if (!bill.name || !Number.isFinite(bill.amount) || bill.amount <= 0 || !bill.due) {
      setFormError("Enter a name, a positive amount, and a due date.");
      return;
    }
    const bills = billTarget ? data.bills.map((item) => item.id === bill.id ? bill : item) : [bill, ...data.bills];
    // Preserve past paid transactions so editing a recurring bill doesn't rewrite historical totals.
    if (!persist({ ...data, bills }, billTarget ? "Bill updated" : "Bill added")) return;
    setFormError("");
    setModal(null);
    setBillTarget(null);
  };

  const saveBudget = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const category = String(values.get("category"));
    const amount = Number(values.get("amount"));
    if (!category || !Number.isFinite(amount) || amount <= 0) {
      setFormError("Choose a category and enter a positive monthly limit.");
      return;
    }
    if (data.budgets.some((budget) => budget.category === category)) {
      setFormError("A budget already exists for this category.");
      return;
    }
    if (!persist({ ...data, budgets: [...data.budgets, { category, limit: amount }] }, "Budget added")) return;
    setFormError("");
    setModal(null);
  };

  const contribute = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!goalTarget) return;
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Enter a positive contribution amount.");
      return;
    }
    const currentGoal = data.goals.find((goal) => goal.id === goalTarget.id);
    const updatedGoals = data.goals.map((goal) => goal.id === goalTarget.id ? { ...goal, saved: goal.saved + amount } : goal);
    const reachedGoal = currentGoal && currentGoal.saved < currentGoal.target && currentGoal.saved + amount >= currentGoal.target;
    const savedSuccessfully = persist({ ...data, goals: updatedGoals }, reachedGoal ? "Goal reached!" : "Contribution recorded");
    if (!savedSuccessfully) return;
    if (reachedGoal) {
      setGoalCelebration({ goalId: currentGoal.id, key: ++goalCelebrationKeyRef.current });
    }
    setFormError("");
    setModal(null);
    setGoalTarget(null);
  };

  const editSavedAmount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!goalTarget) return;
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    if (!Number.isFinite(amount) || amount < 0) {
      setFormError("Enter a valid saved amount.");
      return;
    }
    const updatedGoals = data.goals.map((goal) => goal.id === goalTarget.id ? { ...goal, saved: amount } : goal);
    const reachedGoal = goalTarget.saved < goalTarget.target && amount >= goalTarget.target;
    const savedSuccessfully = persist({ ...data, goals: updatedGoals }, reachedGoal ? "Goal reached!" : "Saved amount updated");
    if (!savedSuccessfully) return;
    if (reachedGoal) {
      setGoalCelebration({ goalId: goalTarget.id, key: ++goalCelebrationKeyRef.current });
    }
    if (amount < goalTarget.target) setSection("Goals");
    setFormError("");
    setModal(null);
    setGoalTarget(null);
  };

  const markBillPaid = (bill: Bill, due: string) => {
    const occurrence = getBillOccurrences(bill).find((item) => item.due === due);
    if (!occurrence) return;
    if (occurrence.paid) {
      const occurrences = getBillOccurrences(bill).map((item): BillOccurrence => item.due === due
        ? { ...item, paid: false, paymentTransactionId: undefined }
        : item);
      const bills = data.bills.map((item) => item.id === bill.id ? {
        ...item,
        occurrences,
        paid: due === bill.due ? false : item.paid,
        paymentTransactionId: due === bill.due ? undefined : item.paymentTransactionId,
      } : item);
      const transactions = data.transactions.filter((item) => item.id !== occurrence.paymentTransactionId);
      persist({ ...data, bills, transactions }, "Bill marked unpaid");
      return;
    }
    setBillPayTarget({ bill, due });
    openModal("payBill");
  };

  const confirmPayBill = (details: PayBillDetails) => {
    if (!billPayTarget) return;
    const { bill, due } = billPayTarget;
    const occurrence = getBillOccurrences(bill).find((item) => item.due === due);
    if (!occurrence) return;
    const transactionId = createId();
    const occurrences = getBillOccurrences(bill).map((item): BillOccurrence => item.due === due
      ? { ...item, paid: true, paymentTransactionId: transactionId }
      : item);
    const bills = data.bills.map((item) => item.id === bill.id ? {
      ...item,
      occurrences,
      paid: due === bill.due ? true : item.paid,
      paymentTransactionId: due === bill.due ? transactionId : item.paymentTransactionId,
    } : item);
    const newTx: Transaction = {
      id: transactionId,
      name: bill.name,
      category: bill.category === "Housing" ? "Rent & housing" : bill.category,
      type: "expense",
      amount: bill.amount,
      date: details.date,
      method: details.method,
      ...(details.upiApp ? { upiApp: details.upiApp } : {}),
      note: `${bill.frequency} bill`,
      ...(details.accountId ? { accountId: details.accountId } : {}),
      referenceId: details.referenceId || generateReferenceId(details.date),
    };
    if (!persist({ ...data, bills, transactions: [newTx, ...data.transactions] }, "Bill paid and recorded as an expense")) return;
    closeModal();
  };

  const deleteTransaction = (id: string) => {
    const transaction = data.transactions.find((item) => item.id === id);
    if (!transaction) return;
    const previousData = data;
    askToConfirm("Delete transaction?", `“${transaction.name}” will be removed from this device.`, "Delete", () => {
      persist({ ...data, transactions: data.transactions.filter((item) => item.id !== id) }, "Transaction deleted", () => {
        try { saveData(previousData); setData(previousData); showNotice("Transaction restored"); } catch { showNotice("Could not restore transaction"); }
      });
    });
  };
  const deleteBill = (id: string) => {
    const bill = data.bills.find((item) => item.id === id);
    if (!bill) return;
    const previousData = data;
    askToConfirm("Remove this bill?", `${bill.name} will be removed from your recurring payments.`, "Remove bill", () => {
      persist({ ...data, bills: data.bills.filter((item) => item.id !== id) }, "Bill removed", () => {
        try { saveData(previousData); setData(previousData); showNotice("Bill restored"); } catch { showNotice("Could not restore bill"); }
      });
    });
  };
  const deleteBudget = (category: string) => {
    const previousData = data;
    askToConfirm("Remove this budget?", `${category} budget will be removed. Existing transactions will remain unchanged.`, "Remove budget", () => {
      persist({ ...data, budgets: data.budgets.filter((item) => item.category !== category) }, "Budget removed", () => {
        try { saveData(previousData); setData(previousData); showNotice("Budget restored"); } catch { showNotice("Could not restore budget"); }
      });
    });
  };
  const exportCsv = (rowsToExport: Transaction[] = filteredTransactions, filename = "finora-transactions.csv") => {
    downloadCsvFile(buildTransactionsCsv(rowsToExport, accounts), filename);
    showNotice(`Exported ${rowsToExport.length} transaction${rowsToExport.length === 1 ? "" : "s"} to CSV`);
  };
  const exportReportCsv = () => {
    const lines = [
      `"Period","Income","Expenses","Net"`,
      ...chartData.map((row) => `"${row.label.replace(/"/g, '""')}","${row.income.toFixed(2)}","${row.expenses.toFixed(2)}","${(row.income - row.expenses).toFixed(2)}"`),
      "",
      `"Top spending category (${currentMonthKey()})","Amount","Share (%)"`,
      ...categoryData.map((item) => `"${item.name.replace(/"/g, '""')}","${item.value.toFixed(2)}","${expenses ? ((item.value / expenses) * 100).toFixed(1) : "0.0"}"`),
    ];
    downloadCsvFile(lines.join("\n"), `finora-report-${period.toLowerCase()}-${todayKey}.csv`);
    showNotice(`${period} report exported to CSV`);
  };
  const downloadCorruptRawCopy = () => {
    const raw = loadCorruptBackup();
    if (!raw) { setCorruptBackupFound(false); return; }
    downloadBlob(new Blob([raw], { type: "application/json" }), `finora-recovered-raw-${todayKey}.json`);
    showNotice("Downloaded preserved raw data copy");
  };

  if (!authenticatedEmail || !profile) {
    return (
      <AuthScreen
        onContinue={handleAuth}
        onClearError={() => setFormError("")}
        onToggleTheme={() => setSettings((prev) => {
          const next: UserSettings = { ...prev, theme: prev.theme === "dark" ? "light" : "dark" };
          try { saveSettings(next); } catch { /* ignore storage errors on auth screen */ }
          return next;
        })}
        error={formError}
        dark={dark}
      />
    );
  }

  return (
    <div className={`app-shell ${dark ? "dark" : ""}`}>
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <BrandLogo />
        <div className="workspace-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ title, icon: Icon }) => (
            <button key={title} className={`nav-item ${section === title || title === "Accounts" && section === "Account details" || title === "Goals" && section === "Completed goals" || title === "Bills & subscriptions" && section === "Bill history" ? "active" : ""}`} onClick={() => changeSection(title)}>
              <Icon size={18} strokeWidth={1.8} /><span>{title}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item settings-link" onClick={() => openModal("settings")}><Settings size={18} /><span>Settings</span></button>
          <button className="nav-item logout-link" onClick={handleLogout}><LogOut size={18} /><span>Log out</span></button>
          <button className="profile profile-button" onClick={() => openModal("profile")} aria-label="View profile">
            <div className="avatar"><ProfileAvatarContents profile={profile} /></div><div className="profile-text"><strong>{profile.fullName}</strong><span>{profile.email}</span></div><Pencil size={15} />
          </button>
        </div>
      </aside>
      {mobileNav && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 4).map(({ title, icon: Icon }) => (
          <button
            type="button"
            key={title}
            className={section === title || (title === "Accounts" && section === "Account details") ? "active" : ""}
            aria-current={section === title || (title === "Accounts" && section === "Account details") ? "page" : undefined}
            onClick={() => changeSection(title)}
          >
            <Icon size={20} strokeWidth={section === title || (title === "Accounts" && section === "Account details") ? 2.4 : 1.8} />
            <span>{title === "Bills & subscriptions" ? "Bills" : title}</span>
          </button>
        ))}
        <button type="button" className={section === "Goals" || section === "Completed goals" || section === "Bills & subscriptions" || section === "Bill history" || section === "Reports" || section === "About" || section === "Contact" ? "active" : ""} onClick={() => setMobileNav(true)}>
          <Menu size={20} strokeWidth={2} />
          <span>More</span>
        </button>
      </nav>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-btn mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumb"><span className="breadcrumb-workspace">Workspace</span><ChevronRight size={14} /><strong>{section}</strong></div></div>
          <div className="topbar-actions">
            <div className="global-search">
              <div className="search-box">
                <Search size={16} />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      if (searchResults.length) {
                        const top = searchResults[0];
                        if (top.accountId) openAccountDetail(top.accountId);
                        else changeSection(top.section);
                        setSearchOpen(false);
                      } else if (query.trim()) {
                        changeSection("Transactions");
                        setSearchOpen(false);
                      }
                    }
                  }}
                  placeholder="Search anything..."
                  aria-label="Search workspace"
                  autoComplete="off"
                />
                {query ? <button type="button" className="search-clear" aria-label="Clear search" onMouseDown={(event) => event.preventDefault()} onClick={() => { setQuery(""); setSearchOpen(true); searchInputRef.current?.focus(); }}><X size={14} /></button> : <kbd>Ctrl K</kbd>}
              </div>
              {searchOpen && query.trim() && <div className="search-results" role="listbox" aria-label="Search results">
                {searchResults.length ? searchResults.map((result, index) => <button type="button" role="option" aria-selected={index === 0} key={`${result.kind}-${result.title}-${result.section}-${result.accountId ?? ""}`} onMouseDown={(event) => event.preventDefault()} onClick={() => { if (result.accountId) openAccountDetail(result.accountId); else changeSection(result.section); setSearchOpen(false); }}>
                  <span className="search-result-icon">{result.kind === "Account" ? <Landmark size={15} /> : result.kind === "Transaction" ? <ArrowDownLeft size={15} /> : result.kind === "Budget" ? <Wallet size={15} /> : result.kind === "Goal" ? <Target size={15} /> : result.kind === "Bill" ? <CalendarDays size={15} /> : <LayoutDashboard size={15} />}</span>
                  <span className="search-result-copy"><strong>{result.title}</strong><small>{result.detail}</small></span>
                  <span className="search-result-kind">{result.kind}</span>
                </button>) : <div className="search-empty"><Search size={16} /><span>No matches for "{query.trim()}"</span></div>}
              </div>}
            </div>
            <button className="icon-btn theme-toggle" aria-label="Toggle color theme" onClick={() => handleSettingsSave({ ...settings, theme: dark ? "light" : "dark" })}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            {(() => {
              const unreadCount = notifications.filter((item) =>
                !readNotificationIds.includes(item.id)
                && !readNotificationIds.includes(`${DISMISSED_NOTIFICATION_PREFIX}${item.id}`),
              ).length;
              return (
                <button
                  type="button"
                  className="icon-btn notification-btn"
                  aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
                  onClick={() => openModal("notifications")}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && (
                    <span className="notif-count-badge" aria-hidden="true">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              );
            })()}
            <button className="user-avatar" type="button" aria-label="Open profile" title="Open profile" aria-haspopup="dialog" onClick={() => openModal("profile")}><ProfileAvatarContents profile={profile} /></button>
          </div>
        </header>
        <div className="content">
          {!isOnline && <div className="offline-banner" role="status"><WifiOff size={15} /><span>You&apos;re offline — changes are still saved locally in this browser.</span></div>}
          {corruptBackupFound && (
            <div className="corrupt-banner" role="alert">
              <span><AlertTriangle size={15} /> Stored data could not be read. A raw copy was preserved so nothing is lost.</span>
              <div>
                <button type="button" onClick={downloadCorruptRawCopy}>Download copy</button>
                <button type="button" onClick={() => { clearCorruptBackup(); setCorruptBackupFound(false); }}>Dismiss</button>
              </div>
            </div>
          )}
          {data.demo && <div className="demo-banner"><span><Sparkles size={15} /> Demo workspace <span className="demo-copy">— sample data is stored only in this browser</span></span><button onClick={() => askToConfirm("Clear demo data?", "Sample accounts, transactions, budgets, goals, and bills on this device will be cleared. This does not affect your profile or settings.", "Clear demo data", () => persist({ ...initialData, accounts: [], transactions: [], budgets: [], goals: [], bills: [], demo: false }, "Demo data cleared"))}>Clear demo data <X size={14} /></button></div>}
          {section === "Overview" && (
            <OverviewPage
              data={data}
              profileName={profile?.fullName || "there"}
              income={income}
              expenses={expenses}
              balance={balance}
              saved={saved}
              budgetSpend={budgetSpend}
              budgetTotal={budgetTotal}
              categoryData={categoryData}
              chartData={chartData}
              period={period}
              setPeriod={setPeriod}
              changeSection={changeSection}
              addTransaction={openNewTransaction}
              onOpenAccount={openAccountDetail}
              onOpenReceipt={openTransactionReceipt}
              onAddAccount={openNewAccount}
            />
          )}
          {section === "Accounts" && <AccountsOverview accounts={accounts} transactions={data.transactions} onAddAccount={openNewAccount} onOpenAccount={openAccountDetail} onEditAccount={openEditAccount} onAddTransaction={openNewTransaction} onTransfer={(fromId) => openNewTransaction("transfer", fromId)} />}
          {section === "Account details" && (() => {
            const activeAccount = accounts.find((item) => item.id === selectedAccountId);
            return activeAccount ? (
              <AccountDetail
                account={activeAccount}
                accounts={accounts}
                transactions={data.transactions}
                onBack={() => changeSection("Accounts")}
                onEditAccount={openEditAccount}
                onDeleteAccount={deleteAccount}
                onAddTransaction={openNewTransaction}
                onTransfer={(fromId) => openNewTransaction("transfer", fromId)}
                onOpenReceipt={openTransactionReceipt}
                onNotify={showNotice}
              />
            ) : (
              <AccountsOverview accounts={accounts} transactions={data.transactions} onAddAccount={openNewAccount} onOpenAccount={openAccountDetail} onEditAccount={openEditAccount} onAddTransaction={openNewTransaction} onTransfer={(fromId) => openNewTransaction("transfer", fromId)} />
            );
          })()}
          {section === "Transactions" && <Transactions rows={filteredTransactions} accounts={accounts} filterType={filterType} setFilterType={setFilterType} addTransaction={openNewTransaction} editTransaction={(item) => { setEditing(item); openModal("transaction"); }} deleteTransaction={deleteTransaction} onOpenReceipt={openTransactionReceipt} exportCsv={exportCsv} />}
          {section === "Budgets" && <Budgets data={data} monthTransactions={monthTransactions} persist={persist} onAdd={() => openModal("budget")} onDelete={deleteBudget} />}
          {(section === "Goals" || section === "Completed goals") && <Goals data={data} setData={persist} setGoalTarget={setGoalTarget} setModal={setModal} confirmDelete={askToConfirm} goalCelebration={goalCelebration} changeSection={changeSection} showCompleted={section === "Completed goals"} />}
          {section === "Bills & subscriptions" && <Bills data={data} addBill={openNewBill} showHistory={() => changeSection("Bill history")} editBill={openEditBill} markBillPaid={markBillPaid} deleteBill={deleteBill} />}
          {section === "Bill history" && <BillHistory data={data} showBills={() => changeSection("Bills & subscriptions")} editBill={openEditBill} markBillPaid={markBillPaid} deleteBill={deleteBill} />}
          {section === "Reports" && <Reports categoryData={categoryData} chartData={chartData} period={period} setPeriod={setPeriod} income={income} expenses={expenses} exportCsv={exportReportCsv} />}
          {section === "About" && (
            <AboutPage
              data={data}
              onNavigate={changeSection}
              onOpenSettings={() => openModal("settings")}
              onExportBackup={() => openModal("backupExport")}
            />
          )}
          {section === "Contact" && profile && <ContactPage profile={profile} theme={settings.theme} onNotify={showNotice} />}
        </div>
      </main>
      {modal && <ModalDialog title={modal === "welcome" ? "Welcome to Finora" : modal === "transaction" ? editing?.id ? "Edit transaction" : editing?.type === "transfer" ? "Transfer between accounts" : "Add transaction" : modal === "account" ? accountTarget ? "Edit account" : "Add an account" : modal === "receipt" ? "Transaction details" : modal === "goal" ? goalTarget ? "Edit goal" : "Create a savings goal" : modal === "bill" ? billTarget ? "Edit recurring payment" : "Add a recurring bill" : modal === "payBill" ? "Mark bill paid" : modal === "contribute" ? `Add to ${goalTarget?.name}` : modal === "editSaved" ? `Edit saved amount for ${goalTarget?.name}` : modal === "budget" ? "Add a category budget" : modal === "profile" ? "Your profile" : modal === "settings" ? "Settings" : modal === "loveLetter" ? "Karthik - Love letter ❤️" : modal === "backupExport" ? "Create encrypted backup" : modal === "backupRestore" ? "Restore from backup" : "Notifications"} onClose={modal === "welcome" ? handleWelcomeSkip : closeModal} className={modal === "welcome" ? "welcome-modal" : modal === "notifications" ? "notification-modal" : modal === "receipt" ? "receipt-modal" : modal === "loveLetter" ? "love-letter-modal" : modal === "backupExport" || modal === "backupRestore" ? "backup-modal" : ""}>
        {modal === "welcome" && profile && <WelcomeModal fullName={profile.fullName} onSave={handleWelcomeSave} onSkip={handleWelcomeSkip} />}
        {modal === "transaction" && <TransactionForm editing={editing} accounts={accounts} upiApps={upiAppOptions} onSubmit={saveTransaction} onCancel={closeModal} error={formError} />}
        {modal === "account" && <AccountForm account={accountTarget} hasAccounts={accounts.length > 0} onSubmit={saveAccount} onCancel={closeModal} error={formError} />}
        {modal === "receipt" && receiptTarget && <TransactionReceiptModal transaction={receiptTarget} accounts={accounts} onEdit={(item) => { setEditing(item); setReceiptTarget(null); openModal("transaction"); }} onDelete={(id) => { closeModal(); deleteTransaction(id); }} onNotify={showNotice} />}
        {modal === "goal" && <GoalForm goal={goalTarget} onSubmit={saveGoal} onCancel={closeModal} error={formError} />}
        {modal === "bill" && <BillForm bill={billTarget} onSubmit={saveBill} onCancel={closeModal} error={formError} />}
        {modal === "payBill" && billPayTarget && (
          <PayBillModal
            bill={billPayTarget.bill}
            due={billPayTarget.due}
            accounts={accounts}
            upiApps={upiAppOptions}
            onSubmit={confirmPayBill}
            onCancel={closeModal}
            error={formError}
          />
        )}
        {modal === "contribute" && <ContributionForm onSubmit={contribute} onCancel={closeModal} error={formError} />}
        {modal === "editSaved" && <SavedAmountForm goal={goalTarget} onSubmit={editSavedAmount} onCancel={closeModal} error={formError} />}
        {modal === "budget" && <BudgetForm budgets={data.budgets} onSubmit={saveBudget} onCancel={closeModal} error={formError} />}
        {modal === "profile" && profile && (
          <UpgradedProfileForm
            profile={profile}
            data={data}
            onSave={handleProfileSave}
            onCancel={closeModal}
            onOpenSettings={() => openModal("settings")}
            onLogout={() => { closeModal(); handleLogout(); }}
            error={formError}
          />
        )}
        {modal === "settings" && (
          <UpgradedSettingsForm
            settings={settings}
            onSave={handleSettingsSave}
            onCancel={closeModal}
            onClearData={clearFinancialData}
            onExportBackup={() => setModal("backupExport")}
            onRestoreBackup={() => setModal("backupRestore")}
            onChangePin={handlePinChange}
            onUpdateSecurityQuestion={handleSecurityQuestionUpdate}
            error={formError}
          />
        )}
        {modal === "backupExport" && <BackupForm mode="export" contents={{ financeData: data, profile, settings, readNotificationIds }} onCancel={closeModal} onRestore={handleBackupRestore} onExportComplete={() => { setModal(null); showNotice("Encrypted backup downloaded"); }} />}
        {modal === "backupRestore" && <BackupForm mode="restore" contents={{ financeData: data, profile, settings, readNotificationIds }} onCancel={closeModal} onRestore={handleBackupRestore} />}
        {modal === "notifications" && (
          <NotificationsPanel
            items={notifications}
            readIds={readNotificationIds}
            onOpen={activateNotification}
            onToggleRead={toggleNotificationRead}
            onDismiss={dismissNotification}
            onClearRead={clearReadNotifications}
            onReadAll={markAllNotificationsRead}
            onSettings={() => openModal("settings")}
          />
        )}
        {modal === "loveLetter" && <LoveLetter />}
      </ModalDialog>}
      {confirmation && <ConfirmDialog confirmation={confirmation} onCancel={() => setConfirmation(null)} onConfirm={() => { confirmation.onConfirm(); setConfirmation(null); }} />}
      {notice && <div className="toast" role="status" aria-live="polite"><Check size={16} /><span>{notice}</span>{undoAction && <button type="button" className="toast-undo" onClick={() => { const action = undoAction; dismissNotice(); action(); }}>Undo</button>}<button type="button" aria-label="Dismiss notification" onClick={dismissNotice}><X size={14} /></button></div>}
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-actions">{action}</div>}</div>;
}

function Transactions({ rows, accounts, filterType, setFilterType, addTransaction, editTransaction, deleteTransaction, onOpenReceipt, exportCsv }: {
  rows: Transaction[]; accounts: Account[]; filterType: string; setFilterType: (value: string) => void; addTransaction: (type?: "income" | "expense" | "transfer") => void;
  editTransaction: (item: Transaction) => void; deleteTransaction: (id: string) => void; onOpenReceipt: (item: Transaction) => void; exportCsv: (rowsToExport?: Transaction[]) => void;
}) {
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [amountOperator, setAmountOperator] = useState<"any" | "greater" | "less">("any");
  const [amountThreshold, setAmountThreshold] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "highest" | "lowest">("newest");
  const amountValue = Number(amountThreshold);
  const hasAmountFilter = amountOperator !== "any" && amountThreshold !== "" && Number.isFinite(amountValue);
  const activeFilterCount = Number(Boolean(dateFrom || dateTo)) + Number(hasAmountFilter) + Number(accountFilter !== "all");
  const filteredRows = rows.filter((item) =>
    (!dateFrom || item.date >= dateFrom)
    && (!dateTo || item.date <= dateTo)
    && (accountFilter === "all" || (accountFilter === "unassigned" ? !item.accountId : isTransactionOnAccount(accountFilter, item)))
    && (!hasAmountFilter || (amountOperator === "greater" ? item.amount > amountValue : item.amount < amountValue)),
  ).sort((a, b) => {
    if (sortBy === "oldest") return a.date.localeCompare(b.date);
    if (sortBy === "highest") return b.amount - a.amount;
    if (sortBy === "lowest") return a.amount - b.amount;
    return b.date.localeCompare(a.date);
  });
  useEffect(() => setPage(1), [rows, dateFrom, dateTo, accountFilter, amountOperator, amountThreshold, sortBy]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
  const clearFilters = () => {
    setDateFrom("");
    setDateTo("");
    setAccountFilter("all");
    setAmountOperator("any");
    setAmountThreshold("");
    setSortBy("newest");
    setFilterType("All");
  };
  return <>
    <PageHeading eyebrow="YOUR MONEY ACTIVITY" title="Transactions" description="Every rupee, accounted for." action={<><button className="button button-outline" onClick={() => exportCsv(filteredRows)}><Download size={16} /> Export CSV</button><button className="button button-primary" onClick={() => addTransaction()}><Plus size={16} /> Add transaction</button></>} />
    <div className="panel transactions-panel">
      <div className="table-toolbar">
        <div className="filter-chips">
          <button type="button" className={`filter-trigger ${filtersOpen ? "filter-trigger-open" : ""}`} aria-expanded={filtersOpen} aria-controls="transaction-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            <Filter size={15} /><span>Filters</span>{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
          </button>
          {["All", "Income", "Expense", "Transfer"].map((item) => <button type="button" key={item} className={filterType === item ? "chip-active" : ""} aria-pressed={filterType === item} onClick={() => setFilterType(item)}>{item}</button>)}
        </div>
        <div className="transaction-toolbar-right">
          <div className="tx-sort-select">
            <CustomSelect
              compact
              ariaLabel="Sort transactions"
              value={sortBy}
              onChange={(value) => {
                if (value === "newest" || value === "oldest" || value === "highest" || value === "lowest") {
                  setSortBy(value);
                }
              }}
              options={[
                { value: "newest", label: "Newest first" },
                { value: "oldest", label: "Oldest first" },
                { value: "highest", label: "Highest amount" },
                { value: "lowest", label: "Lowest amount" },
              ]}
            />
          </div>
          <span className="result-count">{filteredRows.length} transactions</span>
        </div>
      </div>
      {filtersOpen && <div className="transaction-filter-panel" id="transaction-filters">
        <div className="transaction-filter-fields">
          <label className="transaction-filter-field">
            <span>From date</span>
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} />
          </label>
          <label className="transaction-filter-field">
            <span>To date</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} />
          </label>
          {accounts.length > 0 && (
            <div className="transaction-filter-field amount-filter-field">
              <span>Account</span>
              <CustomSelect
                compact
                ariaLabel="Filter by account"
                value={accountFilter}
                onChange={setAccountFilter}
                options={[
                  { value: "all", label: "All accounts" },
                  ...accounts.map((acc) => ({
                    value: acc.id,
                    label: acc.name,
                    description: formatMaskedAccount(acc),
                    icon: <AccountTypeIcon type={acc.type} size={14} />,
                  })),
                  { value: "unassigned", label: "Unassigned" },
                ]}
              />
            </div>
          )}
          <div className="transaction-filter-field amount-filter-field">
            <span>Amount</span>
            <div className="amount-filter-controls">
              <CustomSelect
                compact
                ariaLabel="Amount comparison"
                value={amountOperator}
                onChange={(value) => {
                  const operator = value === "greater" || value === "less" ? value : "any";
                  setAmountOperator(operator);
                  if (operator === "any") setAmountThreshold("");
                }}
                options={[
                  { value: "any", label: "Any amount" },
                  { value: "greater", label: "Greater than" },
                  { value: "less", label: "Less than" },
                ]}
              />
              <input aria-label="Amount threshold in rupees" type="number" min="0" step="0.01" value={amountThreshold} disabled={amountOperator === "any"} placeholder="₹ Amount" onChange={(event) => setAmountThreshold(event.target.value)} />
            </div>
          </div>
        </div>
        <div className="transaction-filter-actions">
          <span>Account, date, and amount filters combine.</span>
          <button type="button" className="plain-link" onClick={clearFilters} disabled={activeFilterCount === 0 && filterType === "All" && amountOperator === "any" && amountThreshold === ""}>Clear filters</button>
        </div>
      </div>}
      {filteredRows.length ? <><div className="transactions-table-wrap"><table className="transactions-table"><thead><tr><th>TRANSACTION</th><th>CATEGORY</th><th>DATE</th><th>ACCOUNT / METHOD</th><th>AMOUNT</th><th /></tr></thead><tbody>{pageRows.map((item, index) => <tr key={item.id}><td><button type="button" className="table-name-btn" onClick={() => onOpenReceipt(item)}><div className={`transaction-icon ${item.type === "transfer" ? "icon-3" : `icon-${index % 5}`}`}>{item.type === "transfer" ? <ArrowLeftRight size={15} /> : item.type === "income" ? <ArrowDownLeft size={16} /> : <CreditCard size={15} />}</div><div><strong>{item.name}</strong><span>{item.note || (item.type === "transfer" ? `To ${findAccountLabel(item.toAccountId, accounts)}` : item.type === "income" ? "Income" : "Expense")}</span></div></button></td><td><span className="category-pill">{item.category}</span></td><td>{formatDate(item.date)}</td><td><div className="table-method-cell"><strong>{item.accountId ? findAccountLabel(item.accountId, accounts) : (item.upiApp ? `${item.method} · ${item.upiApp}` : item.method)}</strong>{item.accountId && <span>{item.upiApp ? `${item.method} · ${item.upiApp}` : item.method}</span>}</div></td><td className={`table-amount ${item.type === "income" ? "positive" : ""}`}>{item.type === "income" ? "+" : item.type === "transfer" ? "" : "−"}{formatMoney(item.amount)}</td><td><div className="row-actions"><button type="button" title="View receipt & download" aria-label={`View receipt for ${item.name}`} onClick={() => onOpenReceipt(item)}><FileText size={15} /></button><button type="button" title="Edit transaction" aria-label={`Edit ${item.name}`} onClick={() => editTransaction(item)}><Pencil size={15} /></button><button type="button" title="Delete transaction" aria-label={`Delete ${item.name}`} onClick={() => deleteTransaction(item.id)}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing {Math.min((page - 1) * pageSize + 1, filteredRows.length)}–{Math.min(page * pageSize, filteredRows.length)} of {filteredRows.length}</span><div><button aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /></button><span>Page {page} of {pageCount}</span><button aria-label="Next page" disabled={page === pageCount} onClick={() => setPage(page + 1)}><ChevronRight size={15} /></button></div></div></> : <EmptyState text="No transactions match your search." />}
    </div>
  </>;
}

function Budgets({ data, monthTransactions, persist, onAdd, onDelete }: { data: FinanceData; monthTransactions: Transaction[]; persist: (data: FinanceData, message?: string) => void; onAdd: () => void; onDelete: (category: string) => void }) {
  const spentFor = (category: string) => monthTransactions.filter((item) => item.type === "expense" && item.category === category).reduce((sum, item) => sum + item.amount, 0);
  const updateLimit = (category: string, currentLimit: number, input: HTMLInputElement) => {
    const amount = Number(input.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      input.value = String(currentLimit);
      return;
    }
    if (amount === currentLimit) return;
    persist({ ...data, budgets: data.budgets.map((budget) => budget.category === category ? { ...budget, limit: amount } : budget) }, `${category} budget updated`);
  };
  return <>
    <PageHeading eyebrow="PLAN WITH PURPOSE" title="Budgets" description="Set a spending plan that works for you." action={<button className="button button-primary" onClick={onAdd}><Plus size={16} /> Add category</button>} />
    <div className="panel budget-overview"><div><div className="budget-overview-icon"><Wallet size={20} /></div><div><h2>Your monthly plan</h2><p>Track spending across {data.budgets.length} categories</p></div></div><div className="budget-overview-stats"><div><span>Spent so far</span><strong>{formatMoney(data.budgets.reduce((sum, budget) => sum + spentFor(budget.category), 0))}</strong></div><div><span>Total budget</span><strong>{formatMoney(data.budgets.reduce((sum, budget) => sum + budget.limit, 0))}</strong></div></div></div>
    <div className="budget-cards">{data.budgets.map((budget, index) => {
      const spent = spentFor(budget.category);
      const percentage = budget.limit ? Math.round(spent / budget.limit * 100) : 0;
      const overBudget = spent > budget.limit;
      const atLimit = spent >= budget.limit;
      const amountOver = spent - budget.limit;
      return <div className="panel category-budget-card" key={budget.category}><div className="category-budget-header"><div className="category-budget-icon" style={{ color: colors[index % colors.length], background: `${colors[index % colors.length]}18` }}><Wallet size={18} /></div><button className="icon-btn small-icon-btn" aria-label={`Remove ${budget.category} budget`} onClick={() => onDelete(budget.category)}><Trash2 size={16} /></button></div><h3>{budget.category}</h3><div className="category-budget-values"><strong>{formatMoney(spent)}</strong><span>of {formatMoney(budget.limit)}</span></div><div className="progress-track budget-progress"><span style={{ width: `${Math.min(percentage, 100)}%`, background: percentage >= 100 ? "#e76d75" : colors[index % colors.length] }} /></div><div className={`budget-status ${percentage >= 90 ? "status-alert" : ""}`}><span>{percentage}% used</span><span>{overBudget ? `${formatMoney(amountOver)} over budget` : atLimit ? "Budget limit reached" : `${formatMoney(Math.max(0, budget.limit - spent))} remaining`}</span></div>{atLimit && <div className="budget-overrun-warning" role="alert"><AlertTriangle size={14} aria-hidden="true" /><span>{overBudget ? <><strong>Budget exceeded by {formatMoney(amountOver)}.</strong> Review spending or adjust the monthly limit.</> : <><strong>You’ve reached your monthly budget limit.</strong> No budget remains; additional spending will exceed it.</>}</span></div>}<label className="limit-edit">Monthly limit <span><span>₹</span><input aria-label={`${budget.category} monthly limit`} type="number" defaultValue={budget.limit} key={`${budget.category}-${budget.limit}`} onBlur={(event) => updateLimit(budget.category, budget.limit, event.currentTarget)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></span></label></div>;
    })}</div>
  </>;
}

function Goals({ data, setData, setGoalTarget, setModal, confirmDelete, goalCelebration, changeSection, showCompleted }: {
  data: FinanceData;
  setData: (data: FinanceData, message?: string) => void;
  setGoalTarget: (goal: SavingsGoal | null) => void;
  setModal: (modal: Modal) => void;
  confirmDelete: (title: string, message: string, confirmLabel: string, onConfirm: () => void) => void;
  goalCelebration: { goalId: string; key: number } | null;
  changeSection: (section: Section) => void;
  showCompleted: boolean;
}) {
  const activeGoals = data.goals.filter((goal) => goal.saved < goal.target);
  const completedGoals = data.goals.filter((goal) => goal.saved >= goal.target);
  const visibleGoals = showCompleted ? completedGoals : activeGoals;
  const celebratedGoal = goalCelebration && completedGoals.find((goal) => goal.id === goalCelebration.goalId);

  return <>
    <PageHeading
      eyebrow={showCompleted ? "GOALS YOU'VE REACHED" : "SAVE FOR WHAT MATTERS"}
      title={showCompleted ? "Completed goals" : "Savings goals"}
      description={showCompleted ? "Your achieved savings goals are kept here." : "Big things start with small, steady steps."}
      action={showCompleted
        ? <button className="button button-outline" onClick={() => changeSection("Goals")}><ChevronLeft size={16} /> Active goals</button>
        : <button className="button button-primary" onClick={() => { setGoalTarget(null); setModal("goal"); }}><Plus size={16} /> New goal</button>}
    />
    {!showCompleted && celebratedGoal && <div key={goalCelebration?.key} className="panel goal-completion-alert" role="status">
      <PartyPopper size={16} />
      <span><strong>Goal reached!</strong> {celebratedGoal.name} has moved to completed goals.</span>
      <button className="plain-link" onClick={() => changeSection("Completed goals")}>View completed <ArrowUpRight size={13} /></button>
      <span className="goal-confetti" aria-hidden="true">{Array.from({ length: 12 }, (_, piece) => <span key={piece} />)}</span>
    </div>}
    <div className="goals-summary">
      <div className="panel"><div className="goal-summary-icon"><Target size={19} /></div><span>{showCompleted ? "Saved toward completed goals" : "Total saved toward active goals"}</span><strong>{formatMoney(visibleGoals.reduce((sum, goal) => sum + goal.saved, 0))}</strong></div>
      <div className="panel"><div className="goal-summary-icon teal"><TrendingUp size={19} /></div><span>{showCompleted ? "Completed target total" : "Combined target"}</span><strong>{formatMoney(visibleGoals.reduce((sum, goal) => sum + goal.target, 0))}</strong></div>
      <div className="panel"><div className="goal-summary-icon gold"><Goal size={19} /></div><span>{showCompleted ? "Completed goals" : "Active goals"}</span><strong>{visibleGoals.length}</strong></div>
    </div>
    {!showCompleted && <div className="goal-history-link">
      <div><strong>Completed goals</strong><span>Review goals you’ve reached</span></div>
      <button className="plain-link" onClick={() => changeSection("Completed goals")}>View completed ({completedGoals.length}) <ArrowUpRight size={13} /></button>
    </div>}
    {visibleGoals.length
      ? <div className={`goals-grid ${showCompleted ? "completed-goals-grid" : ""}`}>{visibleGoals.map((goal, index) => <GoalCard
        key={goal.id}
        goal={goal}
        index={index}
        data={data}
        setData={setData}
        setGoalTarget={setGoalTarget}
        setModal={setModal}
        confirmDelete={confirmDelete}
        goalCelebration={goalCelebration}
        showCompleted={showCompleted}
      />)}</div>
      : <EmptyState text={showCompleted ? "No completed goals yet. Goals will appear here once they reach their target." : "No active goals. Create a goal or review your completed goals."} />}
  </>;
}

function GoalCard({ goal, index, data, setData, setGoalTarget, setModal, confirmDelete, goalCelebration, showCompleted }: {
  goal: SavingsGoal;
  index: number;
  data: FinanceData;
  setData: (data: FinanceData, message?: string) => void;
  setGoalTarget: (goal: SavingsGoal | null) => void;
  setModal: (modal: Modal) => void;
  confirmDelete: (title: string, message: string, confirmLabel: string, onConfirm: () => void) => void;
  goalCelebration: { goalId: string; key: number } | null;
  showCompleted: boolean;
}) {
  const completed = goal.saved >= goal.target;
  const rawPct = goal.target > 0 ? Math.round(goal.saved / goal.target * 100) : 0;
  const percentage = completed ? 100 : Math.min(rawPct, 99);
  const remaining = Math.max(goal.target - goal.saved, 0);
  const isOverdue = !completed && goal.due < localDateKey();
  const months = Math.max(1, Math.ceil((new Date(`${goal.due}T00:00:00`).getTime() - Date.now()) / (30 * 86400000)));
  const celebrating = goalCelebration?.goalId === goal.id;

  return <div className="panel goal-card">
    <div className="goal-card-top">
      <div className={`goal-large-icon goal-color-${index % 3}`}>{index % 3 === 0 ? <ShieldCheck size={21} /> : index % 3 === 1 ? <Zap size={21} /> : <BriefcaseBusiness size={21} />}</div>
      <button className="icon-btn small-icon-btn" aria-label={`Delete ${goal.name}`} onClick={() => confirmDelete("Delete this goal?", `${goal.name} and its saved progress will be removed.`, "Delete goal", () => setData({ ...data, goals: data.goals.filter((item) => item.id !== goal.id) }, "Goal deleted"))}><Trash2 size={16} /></button>
    </div>
    <h3>{goal.name}</h3>
    <p className="goal-date"><CalendarDays size={14} /> Target date {formatDate(goal.due)}</p>
    <div className="goal-amounts">
      <strong>{formatMoney(goal.saved)}</strong>
      <span>of {formatMoney(goal.target)}</span>
      <button className="goal-saved-edit" title="Edit saved amount" aria-label={`Edit saved amount for ${goal.name}`} onClick={() => { setGoalTarget(goal); setModal("editSaved"); }}><Pencil size={12} /></button>
    </div>
    <div className="progress-track goal-progress"><span style={{ width: `${percentage}%`, background: colors[index % colors.length] }} /></div>
    <div className="goal-percent">{percentage}% complete <span>{formatMoney(remaining)} to go</span></div>
    <div key={celebrating ? goalCelebration.key : undefined} role={completed ? "status" : undefined} className={`goal-projection ${completed ? "goal-complete" : ""} ${celebrating ? "goal-celebrating" : ""}`}>
      {completed ? <><PartyPopper size={15} /><span><strong>Goal reached!</strong> You made it happen.</span></> : isOverdue ? <><AlertTriangle size={15} /><span><strong>Target date passed.</strong> Update the date or add {formatMoney(remaining)}.</span></> : <><Sparkles size={15} /><span>Save <strong>{formatMoney(Math.ceil(remaining / months))}/mo</strong> to stay on track</span></>}
      {celebrating && <span className="goal-confetti" aria-hidden="true">{Array.from({ length: 12 }, (_, piece) => <span key={piece} />)}</span>}
    </div>
    <div className="goal-actions">
      {!showCompleted && <button className="button button-primary" onClick={() => { setGoalTarget(goal); setModal("contribute"); }}><Plus size={15} /> Add money</button>}
      <button className="button button-outline" onClick={() => { setGoalTarget(goal); setModal("goal"); }}>Edit goal</button>
    </div>
  </div>;
}

type BillOccurrenceRow = { bill: Bill; occurrence: BillOccurrence };

function BillOccurrenceList({ rows, accounts, transactions, editBill, markBillPaid, deleteBill, showManagementActions = true }: {
  rows: BillOccurrenceRow[];
  accounts: Account[];
  transactions: Transaction[];
  editBill: (bill: Bill) => void;
  markBillPaid: (bill: Bill, due: string) => void;
  deleteBill: (id: string) => void;
  showManagementActions?: boolean;
}) {
  const today = localDateKey();
  const latestDueByBill = new Map<string, string>();
  for (const { bill } of rows) {
    if (!latestDueByBill.has(bill.id)) {
      const occurrences = getBillOccurrences(bill);
      latestDueByBill.set(bill.id, occurrences[occurrences.length - 1]?.due ?? "");
    }
  }
  return <div className="bills-list">{rows.map(({ bill, occurrence }) => {
    const daysOverdue = getDaysOverdue(occurrence.due, today);
    const daysUntilDue = getDaysUntilDue(occurrence.due, today);
    const isOverdue = daysOverdue > 0;
    const status = occurrence.paid ? "Paid" : isOverdue ? `Overdue by ${daysOverdue} day${daysOverdue === 1 ? "" : "s"}` : daysUntilDue === 0 ? "Due today" : `Due in ${daysUntilDue} day${daysUntilDue === 1 ? "" : "s"}`;
    const statusClass = occurrence.paid ? "paid" : isOverdue ? "overdue" : "due";
    const isLatest = latestDueByBill.get(bill.id) === occurrence.due;
    const canManageBill = isLatest || !occurrence.paid;
    const paymentTx = occurrence.paid && occurrence.paymentTransactionId
      ? transactions.find((tx) => tx.id === occurrence.paymentTransactionId)
      : undefined;
    const paidMeta = paymentTx
      ? [
          paymentTx.accountId ? findAccountLabel(paymentTx.accountId, accounts) : "Unassigned",
          paymentTx.upiApp ? `${paymentTx.method} · ${paymentTx.upiApp}` : paymentTx.method,
        ].join(" · ")
      : "";
    return <div className="bill-item" key={`${bill.id}-${occurrence.due}`}>
      <div className="bill-calendar"><span>{new Date(`${occurrence.due}T00:00:00`).toLocaleDateString("en", { month: "short" })}</span><strong>{new Date(`${occurrence.due}T00:00:00`).getDate()}</strong></div>
      <div className="bill-main"><strong>{bill.name}</strong><span>{bill.category} · {bill.frequency}</span>{paidMeta && <span className="bill-paid-meta">{paidMeta}</span>}<span className={`mobile-bill-status ${statusClass}`}>{status}</span></div>
      <strong className="bill-item-amount">{formatMoney(bill.amount)}</strong>
      <span className={`bill-status ${statusClass}`}>{status}</span>
      <div className="bill-row-actions">
        {showManagementActions && canManageBill && <button className="icon-btn small-icon-btn" title={`Edit ${bill.name}`} aria-label={`Edit ${bill.name}`} onClick={() => editBill(bill)}><Pencil size={15} /></button>}
        <button className={`icon-btn small-icon-btn bill-action-icon ${occurrence.paid ? "bill-action-undo" : ""}`} type="button" title={occurrence.paid ? "Undo mark paid" : "Mark paid"} aria-label={occurrence.paid ? `Undo mark paid for ${bill.name}` : `Mark ${bill.name} paid`} onClick={() => markBillPaid(bill, occurrence.due)}>
          {occurrence.paid ? <RotateCcw size={15} /> : <Check size={16} />}
        </button>
        {showManagementActions && canManageBill && <button className="icon-btn small-icon-btn delete-bill" title={`Delete ${bill.name}`} aria-label={`Delete ${bill.name}`} onClick={() => deleteBill(bill.id)}><Trash2 size={15} /></button>}
      </div>
    </div>;
  })}</div>;
}

function Bills({ data, addBill, showHistory, editBill, markBillPaid, deleteBill }: { data: FinanceData; addBill: () => void; showHistory: () => void; editBill: (bill: Bill) => void; markBillPaid: (bill: Bill, due: string) => void; deleteBill: (id: string) => void }) {
  const today = localDateKey();
  const billRows = data.bills.flatMap((bill) => getBillOccurrences(bill)
    .map((occurrence) => ({ bill, occurrence })))
    .sort((first, second) => first.occurrence.due.localeCompare(second.occurrence.due));
  const overdueRows = billRows.filter(({ occurrence }) => !occurrence.paid && getDaysOverdue(occurrence.due, today) > 0);
  const upcomingRows = billRows.filter(({ occurrence }) => !occurrence.paid && getDaysOverdue(occurrence.due, today) === 0);
  const paidRows = billRows.filter(({ occurrence }) => occurrence.paid);
  const monthly = data.bills.reduce((sum, bill) => {
    const months = getBillFrequencyMonths(bill.frequency);
    return sum + (bill.frequency === "Weekly" ? bill.amount * 52 / 12 : months ? bill.amount / months : bill.amount);
  }, 0);
  return <>
    <PageHeading eyebrow="NEVER MISS A PAYMENT" title="Bills & subscriptions" description="A clear view of your recurring commitments." action={<><button className="button button-outline" onClick={showHistory}><History size={16} /> Paid history ({paidRows.length})</button><button className="button button-primary" onClick={addBill}><Plus size={16} /> Add bill</button></>} />
    <div className="bill-summary-grid">
      <div className="panel bill-summary-card"><div className="bill-summary-icon"><CalendarDays size={18} /></div><span>Monthly commitments</span><strong>{formatMoney(monthly)}</strong><small>Estimated recurring total</small></div>
      <div className="panel bill-summary-card"><div className="bill-summary-icon warning"><Bell size={18} /></div><span>Upcoming payments</span><strong>{upcomingRows.filter(({ occurrence }) => !occurrence.paid).length}</strong><small>Awaiting payment</small></div>
      <div className="panel bill-summary-card"><div className="bill-summary-icon overdue-summary"><BellRing size={18} /></div><span>Overdue payments</span><strong>{overdueRows.length}</strong><small>Missed due dates</small></div>
      <div className="panel bill-summary-card"><div className="bill-summary-icon success"><Check size={18} /></div><span>Marked paid</span><strong>{billRows.filter(({ occurrence }) => occurrence.paid).length}</strong><small>Recorded as expenses</small></div>
    </div>
    <div className="panel bills-table-panel">
      <div className="panel-heading"><div><h2>Active recurring payments</h2><p>Marking a bill paid adds one expense record; it does not make a payment.</p></div><span className="result-count">{data.bills.length} bills</span></div>
      {data.bills.length ? <div className="bill-occurrence-groups">
        {overdueRows.length > 0 && <section className="bill-occurrence-group overdue-occurrence-group"><h3>Overdue ({overdueRows.length})</h3><BillOccurrenceList rows={overdueRows} accounts={data.accounts ?? []} transactions={data.transactions} editBill={editBill} markBillPaid={markBillPaid} deleteBill={deleteBill} /></section>}
        {upcomingRows.length > 0 && <section className="bill-occurrence-group"><h3>Upcoming ({upcomingRows.length})</h3><BillOccurrenceList rows={upcomingRows} accounts={data.accounts ?? []} transactions={data.transactions} editBill={editBill} markBillPaid={markBillPaid} deleteBill={deleteBill} /></section>}
      </div> : <EmptyState text="No bills yet. Add a recurring payment to get reminders." />}
    </div>
    <div className="info-note"><ShieldCheck size={17} /><span><strong>Payments stay in your hands.</strong> Finora tracks due dates; it does not connect to your bank or make payments.</span></div>
  </>;
}

function BillHistory({ data, showBills, editBill, markBillPaid, deleteBill }: { data: FinanceData; showBills: () => void; editBill: (bill: Bill) => void; markBillPaid: (bill: Bill, due: string) => void; deleteBill: (id: string) => void }) {
  const paidRows = data.bills.flatMap((bill) => getBillOccurrences(bill)
    .filter((occurrence) => occurrence.paid)
    .map((occurrence) => ({ bill, occurrence })))
    .sort((first, second) => second.occurrence.due.localeCompare(first.occurrence.due));
  return <>
    <PageHeading eyebrow="PAST PAYMENTS" title="Bill history" description="Review previously marked-paid recurring bills." action={<button className="button button-outline" onClick={showBills}><CalendarDays size={16} /> Back to bills</button>} />
    <div className="panel bills-table-panel">
      <div className="panel-heading"><div><h2>Paid history</h2><p>These entries are recorded expenses, not payments made by Finora.</p></div><span className="result-count">{paidRows.length} payments</span></div>
      {paidRows.length ? <BillOccurrenceList rows={paidRows} accounts={data.accounts ?? []} transactions={data.transactions} editBill={editBill} markBillPaid={markBillPaid} deleteBill={deleteBill} showManagementActions={false} /> : <EmptyState text="Paid bill history will appear here." />}
    </div>
  </>;
}

function Reports({ categoryData, chartData, period, setPeriod, income, expenses, exportCsv }: { categoryData: { name: string; value: number }[]; chartData: { label: string; income: number; expenses: number }[]; period: Period; setPeriod: (period: Period) => void; income: number; expenses: number; exportCsv: () => void }) {
  return <>
    <PageHeading eyebrow="YOUR FINANCIAL PICTURE" title="Reports & insights" description="Understand your habits and spot the trends." action={<button className="button button-outline" onClick={exportCsv}><Download size={16} /> Export report</button>} />
    <div className="report-stat-grid"><div className="panel report-stat"><span>Income this month</span><strong className="text-green">{formatMoney(income)}</strong><small>Recorded income</small></div><div className="panel report-stat"><span>Expenses this month</span><strong>{formatMoney(expenses)}</strong><small>Recorded expenses</small></div><div className="panel report-stat"><span>Net savings this month</span><strong className={income - expenses >= 0 ? "text-green" : "text-red"}>{formatMoney(income - expenses)}</strong><small>{income - expenses >= 0 ? "You're spending within your means" : "Expenses are higher than income"}</small></div></div>
    <div className="reports-grid"><section className="panel report-chart-panel"><div className="panel-heading"><div><h2>Income & expenses</h2><p>Compare your cash flow over time</p></div><div className="segmented">{(["Week", "Month", "Quarter", "Year"] as Period[]).map((value) => <button key={value} className={period === value ? "selected" : ""} onClick={() => setPeriod(value)}>{value}</button>)}</div></div><div className="report-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} tickFormatter={(value) => {
  const num = Number(value);
  if (Math.abs(num) >= 100000) return `${(num / 100000).toFixed(1)}L`;
  if (Math.abs(num) >= 1000) return `${Math.round(num / 1000)}k`;
  return String(num);
}} /><Tooltip formatter={(value) => formatMoney(Number(value))} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--text)", boxShadow: "0 10px 28px rgba(0,0,0,.22)" }} labelStyle={{ color: "var(--text)", fontWeight: 600 }} itemStyle={{ color: "var(--text)" }} /><Area type="monotone" dataKey="income" name="Income" stroke="#29b786" strokeWidth={2.5} fill="#29b78626" /><Area type="monotone" dataKey="expenses" name="Expenses" stroke="#8898ed" strokeWidth={2.5} fill="#8898ed26" /></AreaChart></ResponsiveContainer></div></section>
      <section className="panel report-category-panel"><div className="panel-heading"><div><h2>Top spending categories</h2><p>Expense distribution this month</p></div></div>{categoryData.length ? <div className="report-category-list">{categoryData.map((item, index) => <div className="report-category-row" key={item.name}><div><i className="category-dot" style={{ background: colors[index % colors.length] }} /><span>{item.name}</span></div><div className="report-category-amount"><strong>{formatMoney(item.value)}</strong><span>{expenses ? Math.round(item.value / expenses * 100) : 0}%</span></div></div>)}</div> : <EmptyState text="Your category insights will show here." />}</section></div>
    <div className="info-note"><Sparkles size={17} /><span><strong>Insights use your recorded data.</strong> This workspace does not use AI or connect to financial institutions; no figures are estimated from outside your entries.</span></div>
  </>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><div><FileText size={18} /></div><span>{text}</span></div>;
}

function ModalDialog({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: React.ReactNode; className?: string }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    openModalStack.push(titleId);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== titleId) return;
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      const idx = openModalStack.lastIndexOf(titleId);
      if (idx !== -1) openModalStack.splice(idx, 1);
      if (openModalStack.length === 0) {
        document.body.style.overflow = prevOverflow;
      }
    };
  }, [titleId]);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const isCoarsePointer = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    if (!isCoarsePointer) {
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      firstFocusable?.focus();
    } else {
      dialogRef.current?.focus();
    }
    return () => previouslyFocused?.focus();
  }, []);

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div ref={dialogRef} tabIndex={-1} className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId}><div className="modal-header"><h2 id={titleId}>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>{children}</div></div>;
}

function FormError({ children }: { children: string }) {
  return children ? <p className="form-error" role="alert">{children}</p> : null;
}

function TransactionForm({ editing, accounts, upiApps, onSubmit, onCancel, error }: { editing: Transaction | null; accounts: Account[]; upiApps: string[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  const [type, setType] = useState<Transaction["type"]>(editing?.type || "expense");
  const categoryOptions = categories[type];
  const defaultCategory = categoryOptions.includes(editing?.category || "") ? editing?.category : categoryOptions[0];
  const [selectedCategory, setSelectedCategory] = useState(defaultCategory);
  const [selectedMethod, setSelectedMethod] = useState(editing?.method || (type === "transfer" ? "Bank transfer" : "UPI"));
  const initialUpiApp = editing?.upiApp ?? "";
  const [selectedUpiApp, setSelectedUpiApp] = useState(initialUpiApp);
  const [customUpiApp, setCustomUpiApp] = useState("");
  const defaultAccountId = editing?.accountId ?? getDefaultAccountId(accounts) ?? "";
  const [selectedAccountId, setSelectedAccountId] = useState(defaultAccountId);
  const [selectedToAccountId, setSelectedToAccountId] = useState(
    editing?.toAccountId ?? accounts.find((item) => item.id !== defaultAccountId)?.id ?? "",
  );
  const changeType = (next: Transaction["type"]) => {
    setType(next);
    setSelectedCategory(categories[next][0]);
    if (next === "transfer") {
      setSelectedMethod("Bank transfer");
      const fromId = selectedAccountId || getDefaultAccountId(accounts) || accounts[0]?.id || "";
      setSelectedAccountId(fromId);
      if (!selectedToAccountId || selectedToAccountId === fromId) {
        setSelectedToAccountId(accounts.find((item) => item.id !== fromId)?.id ?? "");
      }
    }
  };
  return <form className="modal-form" onSubmit={onSubmit}>
    <label className="form-label">Type<div className="type-toggle">
      <label><input type="radio" name="type" value="expense" checked={type === "expense"} onChange={() => changeType("expense")} /> Expense</label>
      <label><input type="radio" name="type" value="income" checked={type === "income"} onChange={() => changeType("income")} /> Income</label>
      {accounts.length >= 2 && <label><input type="radio" name="type" value="transfer" checked={type === "transfer"} onChange={() => changeType("transfer")} /> Transfer</label>}
    </div></label>
    <div className="form-grid">
      <label className="form-label full-field">Name<input required name="name" maxLength={160} placeholder={type === "transfer" ? "e.g. Move to Cash Wallet" : "e.g. Grocery shopping"} defaultValue={editing?.name} autoFocus /></label>
      <label className="form-label">Amount (₹)<input required min="0.01" step="0.01" name="amount" type="number" placeholder="0.00" defaultValue={editing?.amount || ""} /></label>
      <label className="form-label">Date<input required name="date" type="date" defaultValue={editing?.date || localDateKey()} /></label>
      {accounts.length > 0 && (
        <div className={`form-label ${type === "transfer" ? "" : "full-field"}`}>
          <span>{type === "transfer" ? "From account" : "Account"}</span>
          <CustomSelect
            name="accountId"
            ariaLabel={type === "transfer" ? "From account" : "Account"}
            value={selectedAccountId}
            onChange={(nextId) => {
              setSelectedAccountId(nextId);
              if (nextId && nextId === selectedToAccountId) {
                setSelectedToAccountId(accounts.find((item) => item.id !== nextId)?.id ?? "");
              }
            }}
            options={[
              ...(type !== "transfer" ? [{ value: "", label: "Unassigned" }] : []),
              ...accounts.map((acc) => ({
                value: acc.id,
                label: acc.name,
                description: formatMaskedAccount(acc),
                icon: <AccountTypeIcon type={acc.type} size={14} />,
              })),
            ]}
          />
        </div>
      )}
      {type === "transfer" && accounts.length >= 2 && (
        <div className="form-label">
          <span>To account</span>
          <CustomSelect
            name="toAccountId"
            ariaLabel="To account"
            value={selectedToAccountId}
            onChange={setSelectedToAccountId}
            options={accounts.filter((acc) => acc.id !== selectedAccountId).map((acc) => ({
              value: acc.id,
              label: acc.name,
              description: formatMaskedAccount(acc),
              icon: <AccountTypeIcon type={acc.type} size={14} />,
            }))}
          />
        </div>
      )}
      <div className="form-label">
        <span>Category</span>
        <CustomSelect
          name="category"
          ariaLabel="Category"
          value={selectedCategory}
          onChange={setSelectedCategory}
          options={categoryOptions.map((item) => ({ value: item, label: item }))}
        />
      </div>
      <div className="form-label">
        <span>Payment method</span>
        <CustomSelect
          name="method"
          ariaLabel="Payment method"
          value={selectedMethod}
          onChange={setSelectedMethod}
          options={["UPI", "Cash", "Debit card", "Credit card", "Bank transfer"].map((item) => ({ value: item, label: item }))}
        />
      </div>
      {selectedMethod === "UPI" && (
        <>
          <div className={`form-label ${selectedUpiApp === "__other__" ? "" : "full-field"}`}>
            <span>UPI app <span className="optional">(optional)</span></span>
            <CustomSelect
              name="upiApp"
              ariaLabel="UPI app"
              value={selectedUpiApp}
              onChange={(next) => {
                setSelectedUpiApp(next);
                if (next !== "__other__") setCustomUpiApp("");
              }}
              options={[
                { value: "", label: "Not specified" },
                ...upiApps.map((app) => ({ value: app, label: app })),
                { value: "__other__", label: "+ Other (add custom app)" },
              ]}
            />
          </div>
          {selectedUpiApp === "__other__" && (
            <label className="form-label">
              <span>Custom app name <span className="optional">(optional)</span></span>
              <input
                name="customUpiApp"
                maxLength={40}
                value={customUpiApp}
                onChange={(event) => setCustomUpiApp(event.target.value)}
                placeholder="e.g. Navi, Slice, Jupiter"
                autoFocus
              />
            </label>
          )}
        </>
      )}
      <label className="form-label full-field">Reference ID <span className="optional">(optional — auto-generated if empty)</span><input name="referenceId" maxLength={64} placeholder="e.g. UPI-436120987654" defaultValue={editing?.referenceId || ""} /></label>
      <label className="form-label full-field">Notes <span className="optional">(optional)</span><input name="note" maxLength={2000} placeholder="Add a note..." defaultValue={editing?.note} /></label>
    </div>
    <FormError>{error}</FormError>
    <div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">{editing?.id ? "Save changes" : type === "transfer" ? "Record transfer" : "Add transaction"}</button></div>
  </form>;
}

function GoalForm({ goal, onSubmit, onCancel, error }: { goal: SavingsGoal | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><label className="form-label full-field">Goal name<input name="name" required maxLength={100} placeholder="e.g. Emergency fund" defaultValue={goal?.name} autoFocus /></label><label className="form-label full-field">Target amount (₹)<input name="target" required min="0.01" type="number" step="0.01" placeholder="100000" defaultValue={goal?.target || ""} /></label><label className="form-label full-field">Target date<input name="due" required type="date" defaultValue={goal?.due || ""} /></label></div><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">{goal ? "Save goal" : "Create goal"}</button></div></form>;
}

function BillForm({ bill, onSubmit, onCancel, error }: { bill: Bill | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  const nextDue = bill && getBillOccurrences(bill).find((occurrence) => occurrence.due >= localDateKey() && !occurrence.paid)?.due;
  const customMonths = /^Every (\d+) months?$/i.exec(bill?.frequency || "")?.[1] || "1";
  const [frequency, setFrequency] = useState(getBillFrequencyMonths(bill?.frequency || "") !== null && !["Monthly", "Quarterly", "Yearly"].includes(bill?.frequency || "") ? "Custom" : bill?.frequency || "Monthly");
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><label className="form-label full-field">Bill or subscription<input name="name" required maxLength={160} placeholder="e.g. Home internet" defaultValue={bill?.name} autoFocus /></label><label className="form-label">Amount (₹)<input name="amount" required min="0.01" step="0.01" type="number" placeholder="0.00" defaultValue={bill?.amount || ""} /></label><label className="form-label">Next due date<input name="due" required type="date" defaultValue={nextDue || bill?.due || localDateKey()} /></label><div className="form-label"><span>Category</span><CustomSelect name="category" ariaLabel="Bill category" defaultValue={bill?.category || "Utilities"} options={["Housing", "Utilities", "Insurance", "Entertainment", "Loan / EMI", "Other"].map((item) => ({ value: item, label: item }))} /></div><div className="form-label"><span>Frequency</span><CustomSelect name="frequency" ariaLabel="Bill frequency" value={frequency} onChange={setFrequency} options={[...["Monthly", "Weekly", "Quarterly", "Yearly"].map((item) => ({ value: item, label: item })), { value: "Custom", label: "Custom (months)" }]} /></div>{frequency === "Custom" && <label className="form-label">Repeat every (months)<input name="customMonths" required min="1" step="1" type="number" defaultValue={customMonths} /></label>}</div><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">{bill ? "Save changes" : "Add bill"}</button></div></form>;
}

function ContributionForm({ onSubmit, onCancel, error }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  return <form className="modal-form" onSubmit={onSubmit}><label className="form-label">Contribution amount (₹)<input name="amount" required min="0.01" step="0.01" type="number" placeholder="0.00" autoFocus /></label><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit"><Plus size={15} /> Record contribution</button></div></form>;
}

function SavedAmountForm({ goal, onSubmit, onCancel, error }: { goal: SavingsGoal | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  return <form className="modal-form" onSubmit={onSubmit}><label className="form-label">Total saved amount (₹)<input name="amount" required min="0" step="0.01" type="number" placeholder="0.00" defaultValue={goal?.saved ?? ""} autoFocus /></label><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">Save amount</button></div></form>;
}

function BudgetForm({ budgets, onSubmit, onCancel, error }: { budgets: Budget[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  const existing = new Set(budgets.map((budget) => budget.category));
  const available = categories.expense.filter((category) => !existing.has(category));
  const [selectedCategory, setSelectedCategory] = useState(available[0] ?? "");
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><div className="form-label full-field"><span>Expense category</span><CustomSelect name="category" ariaLabel="Expense category" value={selectedCategory} onChange={setSelectedCategory} disabled={!available.length} placeholder="No categories left" options={available.map((category) => ({ value: category, label: category }))} />{available.length > 0 && <small className="optional">{available.length} unbudgeted categor{available.length === 1 ? "y" : "ies"} available</small>}</div><label className="form-label full-field">Monthly limit (₹)<input name="amount" required min="0.01" step="0.01" type="number" placeholder="5000" /></label></div>{!available.length && <FormError>All available expense categories already have a budget.</FormError>}<FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit" disabled={!available.length}><Plus size={15} /> Add budget</button></div></form>;
}

function ProfileAvatarContents({ profile }: { profile: UserProfile }) {
  return profile.photoDataUrl ? <img src={profile.photoDataUrl} alt="" /> : profile.fullName.charAt(0).toUpperCase();
}

function BackupForm({ mode, contents, onCancel, onRestore, onExportComplete }: {
  mode: "export" | "restore";
  contents: BackupContents;
  onCancel: () => void;
  onRestore: (contents: BackupContents) => void;
  onExportComplete?: () => void;
}) {
  const [passphrase, setPassphrase] = useState("");
  const [confirmationPassphrase, setConfirmationPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const passphraseError = validateBackupPassphrase(passphrase);
    if (passphraseError) {
      setError(passphraseError);
      return;
    }
    if (mode === "export" && passphrase !== confirmationPassphrase) {
      setError("The passphrases do not match.");
      return;
    }
    if (mode === "restore" && !file) {
      setError("Choose a Finora backup file to continue.");
      return;
    }
    if (mode === "restore" && file && file.size > 36 * 1024 * 1024) {
      setError("This backup file is too large to restore.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "export") {
        const serialized = await encryptBackup(contents, passphrase);
        downloadBlob(new Blob([serialized], { type: "application/json" }), `finora-backup-${localDateKey()}.finora-backup`);
        onExportComplete?.();
      } else if (file) {
        const decrypted = await decryptBackup(await file.text(), passphrase);
        setPassphrase("");
        onRestore(decrypted);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The backup could not be processed.");
    } finally {
      setBusy(false);
    }
  };

  return <form className="modal-form backup-form" onSubmit={submit}>
    {mode === "export" ? <>
      <p className="backup-intro">Create a password-protected copy of your finance records, profile and photo, settings, and notification state. The file is encrypted on this device before it is downloaded.</p>
      <label className="form-label">
        <span className="auth-label-row">
          <span>Backup passphrase</span>
          <button type="button" className="plain-link auth-reveal-btn" onClick={() => setShowPassphrase((v) => !v)} aria-label={showPassphrase ? "Hide passphrase" : "Show passphrase"}>
            {showPassphrase ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Show</>}
          </button>
        </span>
        <input type={showPassphrase ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required value={passphrase} onChange={(event) => setPassphrase(event.currentTarget.value)} placeholder="At least 12 characters" />
      </label>
      <label className="form-label">Confirm passphrase<input type={showPassphrase ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required value={confirmationPassphrase} onChange={(event) => setConfirmationPassphrase(event.currentTarget.value)} placeholder="Enter the same passphrase again" /></label>
      <p className="settings-note">Keep this passphrase safe. Finora does not store it, and it cannot be recovered if you forget it.</p>
    </> : <>
      <p className="backup-intro">Choose a Finora encrypted backup and enter the passphrase used when it was created. Your current browser data will not change unless you confirm the restore.</p>
      <label className="form-label">Backup file<input type="file" accept=".finora-backup,application/json,.json" required onChange={(event) => { setFile(event.currentTarget.files?.[0] ?? null); setError(""); }} /></label>
      {file && <p className="backup-file-name">{file.name}</p>}
      <label className="form-label">
        <span className="auth-label-row">
          <span>Backup passphrase</span>
          <button type="button" className="plain-link auth-reveal-btn" onClick={() => setShowPassphrase((v) => !v)} aria-label={showPassphrase ? "Hide passphrase" : "Show passphrase"}>
            {showPassphrase ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Show</>}
          </button>
        </span>
        <input type={showPassphrase ? "text" : "password"} autoComplete="current-password" minLength={12} maxLength={128} required value={passphrase} onChange={(event) => setPassphrase(event.currentTarget.value)} placeholder="Enter your backup passphrase" />
      </label>
    </>}
    <FormError>{error}</FormError>
    <div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel} disabled={busy}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Working…" : mode === "export" ? <><Download size={15} /> Download backup</> : <><ShieldCheck size={15} /> Verify backup</>}</button></div>
  </form>;
}

function LoveLetter() {
  return <article className="love-letter" aria-label="Love letter from Karthik to Siamala">
    <div className="love-letter-floating-hearts" aria-hidden="true"><span>♥</span><span>♥</span><span>♥</span><span>♥</span></div>
    <div className="love-letter-seal"><Heart size={22} fill="currentColor" /></div>
    <p className="love-letter-eyebrow"><Sparkles size={13} /> A LITTLE NOTE FOR YOU</p>
    <h3>My dearest Siamala,</h3>
    <p>Life feels brighter with your kindness, your laughter, and all the little moments we share.</p>
    <p>Thank you for being someone I can always cherish. I hope this note reminds you that you are loved, today and every day.</p>
    <p className="love-letter-signature">With all my love,<strong>Karthik ❤️</strong></p>
  </article>;
}

function ConfirmDialog({ confirmation, onCancel, onConfirm }: { confirmation: Confirmation; onCancel: () => void; onConfirm: () => void }) {
  const Icon = confirmation.icon || Trash2;
  return <ModalDialog title={confirmation.title} onClose={onCancel} className="confirmation-modal"><div className="confirm-content"><div className="confirm-icon"><Icon size={24} /></div><p>{confirmation.message}</p><div className="modal-actions"><button type="button" className="button button-outline" onClick={onCancel}>Cancel</button><button type="button" className="button button-danger" onClick={onConfirm}>{confirmation.confirmLabel}</button></div></div></ModalDialog>;
}

export default App;
