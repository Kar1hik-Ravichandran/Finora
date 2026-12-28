import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,   ArrowDownLeft, ArrowUpRight, Bell, BellRing, BriefcaseBusiness, Camera,
  CalendarDays, Check, ChevronLeft, ChevronRight, CreditCard, Download, Ellipsis, FileText, Filter, History,
  Goal, HandCoins, Heart, House, Info, LayoutDashboard, LogOut, Mail, Menu, Moon, PartyPopper, Pencil, Plus, RotateCcw, Search, Send, Settings, Upload,
  ShieldCheck, Sparkles, Sun, Target, Trash2, TrendingUp, UserRound, Wallet, X, Zap,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  authenticateLocalAccount, categories, currentMonthKey, defaultSettings, findLocalAccount, formatDate, formatMoney, getBillFrequencyMonths, getBillOccurrences, getDaysOverdue, getDaysUntilDue, initialData,
  loadActiveAccount, loadData, loadLegacyProfile, loadProfile, loadReadNotifications, loadSettings,
  localDateKey, logoutLocalAccount, registerLocalAccount, restoreLocalBackup, saveData, saveProfile, saveReadNotifications, saveSettings, updateLocalAccountPin,
} from "./data";
import { createContactMailto } from "./contact";
import { decryptBackup, encryptBackup } from "./backup";
import type { BackupContents, Bill, BillOccurrence, Budget, FinanceData, FinanceNotification, Goal as SavingsGoal, Transaction, UserProfile, UserSettings } from "./types";

type Section = "Overview" | "Transactions" | "Budgets" | "Goals" | "Completed goals" | "Bills & subscriptions" | "Bill history" | "Reports" | "About" | "Contact";
type Modal = "transaction" | "goal" | "bill" | "contribute" | "editSaved" | "budget" | "profile" | "settings" | "notifications" | "loveLetter" | "backupExport" | "backupRestore" | null;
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
  { title: "Transactions", icon: ArrowDownLeft },
  { title: "Budgets", icon: Wallet },
  { title: "Goals", icon: Target },
  { title: "Bills & subscriptions", icon: CalendarDays },
  { title: "Reports", icon: FileText },
  { title: "About", icon: Info },
  { title: "Contact", icon: Mail },
];
const colors = ["#7188ec", "#29b786", "#f3a64a", "#8c6ce3", "#e66d78", "#50a9bc", "#a9b879", "#b58b70"];
const now = new Date();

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
  const [data, setData] = useState<FinanceData>(loadData);
  const [profile, setProfile] = useState<UserProfile | null>(loadProfile);
  const [settings, setSettings] = useState<UserSettings>(loadSettings);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(loadReadNotifications);
  const [section, setSection] = useState<Section>("Overview");
  const [period, setPeriod] = useState<Period>("Month");
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [modal, setModal] = useState<Modal>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [goalTarget, setGoalTarget] = useState<SavingsGoal | null>(null);
  const [goalCelebration, setGoalCelebration] = useState<{ goalId: string; key: number } | null>(null);
  const [billTarget, setBillTarget] = useState<Bill | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [notice, setNotice] = useState("");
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
  };
  const showNotice = (message: string) => {
    if (noticeTimeoutRef.current !== null) window.clearTimeout(noticeTimeoutRef.current);
    setNotice(message);
    noticeTimeoutRef.current = window.setTimeout(() => {
      noticeTimeoutRef.current = null;
      setNotice("");
    }, 5000);
  };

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

  const persist = (next: FinanceData, message = "Changes saved") => {
    const leavingDemo = data.demo;
    const savedData = leavingDemo ? {
      ...next,
      demo: false,
      transactions: next.transactions.filter((item) => !initialData.transactions.some((sample) => JSON.stringify(sample) === JSON.stringify(item))),
      budgets: next.budgets.filter((item) => !initialData.budgets.some((sample) => sample.category === item.category && sample.limit === item.limit)),
      goals: next.goals.filter((item) => !initialData.goals.some((sample) => JSON.stringify(sample) === JSON.stringify(item))),
      bills: next.bills.filter((item) => !initialData.bills.some((sample) => JSON.stringify(sample) === JSON.stringify(item))),
    } : { ...next, demo: false };
    try {
      saveData(savedData);
      setData(savedData);
      showNotice(leavingDemo ? `${message}. Sample records cleared.` : message);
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
  const handleAuth = async (mode: "new" | "existing", email: string, pin: string, fullName: string, confirmPin: string) => {
    const normalizedEmail = email.trim().toLowerCase();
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
      }
      loadAccountWorkspace();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not open this local account.");
    }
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
    setConfirmation({
      title: "Replace local data with this backup?",
      message: "This replaces the finance records, profile, preferences, and notification state saved in this browser. You cannot undo this unless you have another backup.",
      confirmLabel: "Restore backup",
      icon: ShieldCheck,
      onConfirm: () => {
        try {
          restoreLocalBackup(contents);
          setData(contents.financeData);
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
    "This permanently removes all transactions, budgets, goals, and bills saved in this browser. Your profile and settings will be kept.",
    "Clear financial data",
    () => {
      const emptyData: FinanceData = { ...initialData, transactions: [], budgets: [], goals: [], bills: [], demo: false };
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
  const markNotificationRead = (id: string) => {
    const updated = [...new Set([...readNotificationIds, id])];
    try {
      saveReadNotifications(updated);
      setReadNotificationIds(updated);
    } catch {
      showNotice("Could not save notification status");
    }
  };
  const markAllNotificationsRead = () => {
    const updated = [...new Set([...readNotificationIds, ...notifications.map((item) => item.id)])];
    try {
      saveReadNotifications(updated);
      setReadNotificationIds(updated);
      showNotice("Notifications marked as read");
    } catch {
      showNotice("Could not save notification status");
    }
  };

  const monthKey = currentMonthKey();
  const monthTransactions = data.transactions.filter((transaction) => transaction.date.startsWith(monthKey));
  const income = monthTransactions.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
  const expenses = monthTransactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
  const balance = data.transactions.reduce((sum, item) => sum + (item.type === "income" ? item.amount : -item.amount), 0);
  const saved = data.goals.reduce((sum, goal) => sum + goal.saved, 0);
  const budgetTotal = data.budgets.reduce((sum, budget) => sum + budget.limit, 0);
  const budgetSpend = data.budgets.reduce((sum, budget) => sum + monthTransactions
    .filter((item) => item.type === "expense" && item.category === budget.category)
    .reduce((subtotal, item) => subtotal + item.amount, 0), 0);

  const notifications = useMemo<FinanceNotification[]>(() => {
    const items: FinanceNotification[] = [];
    if (settings.billReminders) {
      const today = new Date(`${todayKey}T00:00:00`);
      data.bills.forEach((bill) => getBillOccurrences(bill).filter((occurrence) => !occurrence.paid).forEach((occurrence) => {
        const dueDate = new Date(`${occurrence.due}T00:00:00`);
        const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / 86400000);
        if (daysUntilDue <= 7) {
          const description = daysUntilDue < 0
            ? `Overdue by ${Math.abs(daysUntilDue)} day${daysUntilDue === -1 ? "" : "s"} · ${formatMoney(bill.amount)}`
            : daysUntilDue === 0
              ? `Due today · ${formatMoney(bill.amount)}`
              : `Due in ${daysUntilDue} day${daysUntilDue === 1 ? "" : "s"} · ${formatMoney(bill.amount)}`;
          items.push({ id: `bill-${bill.id}-${occurrence.due}`, title: bill.name, description, action: "Bills & subscriptions" });
        }
      }));
    }
    if (settings.budgetAlerts) {
      data.budgets.forEach((budget) => {
        const spent = data.transactions.filter((item) => item.type === "expense" && item.category === budget.category && item.date.startsWith(monthKey)).reduce((sum, item) => sum + item.amount, 0);
        const ratio = spent / budget.limit;
        const level = ratio >= 1 ? 100 : ratio >= 0.9 ? 90 : ratio >= 0.75 ? 75 : 0;
        if (level) {
          items.push({
            id: `budget-${monthKey}-${budget.category}-${level}`,
            title: `${budget.category} budget at ${level}%`,
            description: `${formatMoney(spent)} spent of ${formatMoney(budget.limit)} this month`,
            action: "Budgets",
          });
        }
      });
    }
    if (profile?.fullName.trim().replace(/\s+/g, " ").toLowerCase() === "siamala karthik") {
      items.push({
        id: "karthik-love-letter",
        title: "Karthik - Love letter ❤️",
        description: "A little note, written just for you.",
        kind: "love-letter",
      });
    }
    return items.sort((a, b) => a.title.localeCompare(b.title));
  }, [data.bills, data.budgets, data.transactions, profile?.fullName, settings, todayKey]);

  const categoryData = useMemo(() => {
    const groups = monthTransactions.filter((item) => item.type === "expense").reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] || 0) + item.amount;
      return acc;
    }, {});
    return Object.entries(groups).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [monthTransactions]);

  const chartData = useMemo(() => {
    const rows: { label: string; income: number; expenses: number }[] = [];
    if (period === "Week") {
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const key = localDateKey(date);
        const values = data.transactions.filter((item) => item.date === key);
        rows.push({ label: new Intl.DateTimeFormat("en", { weekday: "short" }).format(date), income: values.filter((x) => x.type === "income").reduce((s, x) => s + x.amount, 0), expenses: values.filter((x) => x.type === "expense").reduce((s, x) => s + x.amount, 0) });
      }
    } else {
      const count = period === "Year" ? 12 : period === "Quarter" ? 3 : 6;
      for (let i = count - 1; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const values = data.transactions.filter((item) => item.date.startsWith(key));
        rows.push({ label: new Intl.DateTimeFormat("en", { month: "short", ...(period === "Year" ? { year: "2-digit" as const } : {}) }).format(date), income: values.filter((x) => x.type === "income").reduce((s, x) => s + x.amount, 0), expenses: values.filter((x) => x.type === "expense").reduce((s, x) => s + x.amount, 0) });
      }
    }
    return rows;
  }, [data.transactions, period]);

  const filteredTransactions = data.transactions.filter((item) => {
    const matchQuery = `${item.name} ${item.category} ${item.method} ${item.note} ${item.amount} ${item.date}`.toLowerCase().includes(query.toLowerCase());
    const matchType = filterType === "All" || item.type === filterType.toLowerCase();
    return matchQuery && matchType;
  }).sort((a, b) => b.date.localeCompare(a.date));

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];

    const sections = navItems
      .filter(({ title }) => title.toLowerCase().includes(normalized))
      .map(({ title }) => ({ kind: "Section", title, detail: "Open page", section: title }));
    const transactions = data.transactions
      .filter((item) => `${item.name} ${item.category} ${item.method} ${item.note} ${item.amount} ${item.date}`.toLowerCase().includes(normalized))
      .slice(0, 5)
      .map((item) => ({ kind: "Transaction", title: item.name, detail: `${item.category} · ${formatMoney(item.amount)}`, section: "Transactions" as Section }));
    const budgets = data.budgets
      .filter((item) => item.category.toLowerCase().includes(normalized))
      .map((item) => ({ kind: "Budget", title: item.category, detail: `Monthly limit · ${formatMoney(item.limit)}`, section: "Budgets" as Section }));
    const goals = data.goals
      .filter((item) => item.name.toLowerCase().includes(normalized))
      .map((item) => ({ kind: "Goal", title: item.name, detail: `${formatMoney(item.saved)} of ${formatMoney(item.target)}`, section: "Goals" as Section }));
    const bills = data.bills
      .filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(normalized))
      .map((item) => ({ kind: "Bill", title: item.name, detail: `${item.category} · ${formatMoney(item.amount)}`, section: "Bills & subscriptions" as Section }));

    return [...sections, ...transactions, ...budgets, ...goals, ...bills].slice(0, 8);
  }, [query, data.transactions, data.budgets, data.goals, data.bills]);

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
  const openNewTransaction = (type?: "income" | "expense") => {
    setFormError("");
    setEditing(type ? ({ id: "", name: "", category: type === "income" ? "Salary" : "Food & groceries", type, amount: 0, date: localDateKey(), method: "UPI", note: "" } satisfies Transaction) : null);
    setModal("transaction");
  };
  const saveTransaction = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const transaction: Transaction = {
      id: editing?.id || crypto.randomUUID(),
      name: String(values.get("name")).trim(),
      category: String(values.get("category")),
      type: String(values.get("type")) as Transaction["type"],
      amount: Number(values.get("amount")),
      date: String(values.get("date")),
      method: String(values.get("method")),
      note: String(values.get("note")).trim(),
    };
    if (!transaction.name || !Number.isFinite(transaction.amount) || transaction.amount <= 0 || !transaction.date) {
      setFormError("Enter a name, a positive amount, and a date.");
      return;
    }
    const transactions = editing?.id
      ? data.transactions.map((item) => item.id === transaction.id ? transaction : item)
      : [transaction, ...data.transactions];
    persist({ ...data, transactions }, editing?.id ? "Transaction updated" : "Transaction added");
    setFormError("");
    setModal(null);
    setEditing(null);
  };

  const saveGoal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const goal: SavingsGoal = {
      id: goalTarget?.id || crypto.randomUUID(),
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
    if (reachedGoal && savedSuccessfully) {
      setGoalCelebration({ goalId: goal.id, key: ++goalCelebrationKeyRef.current });
    }
    if (savedSuccessfully && goal.saved < goal.target) setSection("Goals");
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
      id: billTarget?.id || crypto.randomUUID(),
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
    const paymentIds = new Set(billTarget ? getBillOccurrences(billTarget)
      .map((occurrence) => occurrence.paymentTransactionId)
      .filter((id): id is string => Boolean(id)) : []);
    const transactions = data.transactions.map((item) => paymentIds.has(item.id)
      ? { ...item, name: bill.name, amount: bill.amount, category: bill.category === "Housing" ? "Rent & housing" : bill.category }
      : item);
    persist({ ...data, bills, transactions }, billTarget ? "Bill updated" : "Bill added");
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
    persist({ ...data, budgets: [...data.budgets, { category, limit: amount }] }, "Budget added");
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
    if (reachedGoal && savedSuccessfully) {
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
    if (reachedGoal && savedSuccessfully) {
      setGoalCelebration({ goalId: goalTarget.id, key: ++goalCelebrationKeyRef.current });
    }
    if (savedSuccessfully && amount < goalTarget.target) setSection("Goals");
    setFormError("");
    setModal(null);
    setGoalTarget(null);
  };

  const markBillPaid = (bill: Bill, due: string) => {
    const occurrence = getBillOccurrences(bill).find((item) => item.due === due);
    if (!occurrence) return;
    const transactionId = crypto.randomUUID();
    const occurrences = getBillOccurrences(bill).map((item): BillOccurrence => item.due === due
      ? { ...item, paid: !occurrence.paid, paymentTransactionId: occurrence.paid ? undefined : transactionId }
      : item);
    const bills = data.bills.map((item) => item.id === bill.id ? {
      ...item,
      occurrences,
      paid: due === bill.due ? !occurrence.paid : item.paid,
      paymentTransactionId: due === bill.due
        ? occurrence.paid ? undefined : transactionId
        : item.paymentTransactionId,
    } : item);
    const transactions = occurrence.paid
      ? data.transactions.filter((item) => item.id !== occurrence.paymentTransactionId)
      : [{
        id: transactionId,
        name: bill.name,
        category: bill.category === "Housing" ? "Rent & housing" : bill.category,
        type: "expense" as const,
        amount: bill.amount,
        date: localDateKey(),
        method: "Bank transfer",
        note: `${bill.frequency} bill`,
      }, ...data.transactions];
    persist({ ...data, bills, transactions }, occurrence.paid ? "Bill marked unpaid" : "Bill paid and recorded as an expense");
  };

  const deleteTransaction = (id: string) => {
    const transaction = data.transactions.find((item) => item.id === id);
    if (!transaction) return;
    askToConfirm("Delete transaction?", `“${transaction.name}” will be permanently removed from this device.`, "Delete", () => {
      persist({ ...data, transactions: data.transactions.filter((item) => item.id !== id) }, "Transaction deleted");
    });
  };
  const deleteBill = (id: string) => {
    const bill = data.bills.find((item) => item.id === id);
    if (!bill) return;
    askToConfirm("Remove this bill?", `${bill.name} will be removed from your recurring payments.`, "Remove bill", () => {
      persist({ ...data, bills: data.bills.filter((item) => item.id !== id) }, "Bill removed");
    });
  };
  const deleteBudget = (category: string) => {
    askToConfirm("Remove this budget?", `${category} budget will be removed. Existing transactions will remain unchanged.`, "Remove budget", () => {
      persist({ ...data, budgets: data.budgets.filter((item) => item.category !== category) }, "Budget removed");
    });
  };
  const exportCsv = () => {
    const rows = [["Date", "Name", "Type", "Category", "Amount (INR)", "Payment method", "Notes"], ...filteredTransactions.map((item) => [item.date, item.name, item.type, item.category, String(item.amount), item.method, item.note])];
    const safeField = (field: string) => {
      const normalized = /^[=+\-@]/.test(field) ? `'${field}` : field;
      return `"${normalized.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((row) => row.map((field) => safeField(field)).join(",")).join("\r\n");
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    link.href = url;
    link.download = "finora-transactions.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!authenticatedEmail || !profile) return <AuthScreen onContinue={handleAuth} error={formError} dark={dark} />;

  return (
    <div className={`app-shell ${dark ? "dark" : ""}`}>
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <BrandLogo />
        <div className="workspace-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ title, icon: Icon }) => (
            <button key={title} className={`nav-item ${section === title || title === "Goals" && section === "Completed goals" || title === "Bills & subscriptions" && section === "Bill history" ? "active" : ""}`} onClick={() => changeSection(title)}>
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
            className={section === title || title === "Goals" && section === "Completed goals" ? "active" : ""}
            aria-current={section === title || title === "Goals" && section === "Completed goals" ? "page" : undefined}
            onClick={() => changeSection(title)}
          >
            <Icon size={20} strokeWidth={section === title ? 2.4 : 1.8} />
            <span>{title === "Bills & subscriptions" ? "Bills" : title}</span>
          </button>
        ))}
        <button type="button" className={section === "Bills & subscriptions" || section === "Bill history" || section === "Reports" || section === "About" || section === "Contact" ? "active" : ""} onClick={() => setMobileNav(true)}>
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
                        changeSection(searchResults[0].section);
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
                {searchResults.length ? searchResults.map((result, index) => <button type="button" role="option" aria-selected={index === 0} key={`${result.kind}-${result.title}-${result.section}`} onMouseDown={(event) => event.preventDefault()} onClick={() => { changeSection(result.section); setSearchOpen(false); }}>
                  <span className="search-result-icon">{result.kind === "Transaction" ? <ArrowDownLeft size={15} /> : result.kind === "Budget" ? <Wallet size={15} /> : result.kind === "Goal" ? <Target size={15} /> : result.kind === "Bill" ? <CalendarDays size={15} /> : <LayoutDashboard size={15} />}</span>
                  <span className="search-result-copy"><strong>{result.title}</strong><small>{result.detail}</small></span>
                  <span className="search-result-kind">{result.kind}</span>
                </button>) : <div className="search-empty"><Search size={16} /><span>No matches for "{query.trim()}"</span></div>}
              </div>}
            </div>
            <button className="icon-btn theme-toggle" aria-label="Toggle color theme" onClick={() => handleSettingsSave({ ...settings, theme: dark ? "light" : "dark" })}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="icon-btn notification-btn" aria-label={`Notifications${notifications.filter((item) => !readNotificationIds.includes(item.id)).length ? `, ${notifications.filter((item) => !readNotificationIds.includes(item.id)).length} unread` : ""}`} onClick={() => openModal("notifications")}><Bell size={18} />{notifications.some((item) => !readNotificationIds.includes(item.id)) && <span />}</button>
            <button className="user-avatar" type="button" aria-label="Open profile" title="Open profile" aria-haspopup="dialog" onClick={() => openModal("profile")}><ProfileAvatarContents profile={profile} /></button>
          </div>
        </header>
        <div className="content">
          {data.demo && <div className="demo-banner"><span><Sparkles size={15} /> Demo workspace <span className="demo-copy">— sample data is stored only in this browser</span></span><button onClick={() => askToConfirm("Clear demo data?", "Sample transactions, budgets, goals, and bills on this device will be cleared. This does not affect your profile or settings.", "Clear demo data", () => persist({ ...initialData, transactions: [], budgets: [], goals: [], bills: [], demo: false }, "Demo data cleared"))}>Clear demo data <X size={14} /></button></div>}
          {section === "Overview" && <Overview data={data} profileName={profile?.fullName || "there"} income={income} expenses={expenses} balance={balance} saved={saved} budgetSpend={budgetSpend} budgetTotal={budgetTotal} categoryData={categoryData} chartData={chartData} period={period} setPeriod={setPeriod} changeSection={changeSection} addTransaction={openNewTransaction} markBillPaid={markBillPaid} />}
          {section === "Transactions" && <Transactions rows={filteredTransactions} filterType={filterType} setFilterType={setFilterType} addTransaction={openNewTransaction} editTransaction={(item) => { setEditing(item); openModal("transaction"); }} deleteTransaction={deleteTransaction} exportCsv={exportCsv} />}
          {section === "Budgets" && <Budgets data={data} monthTransactions={monthTransactions} persist={persist} onAdd={() => openModal("budget")} onDelete={deleteBudget} />}
          {(section === "Goals" || section === "Completed goals") && <Goals data={data} setData={persist} setGoalTarget={setGoalTarget} setModal={setModal} confirmDelete={askToConfirm} goalCelebration={goalCelebration} changeSection={changeSection} showCompleted={section === "Completed goals"} />}
          {section === "Bills & subscriptions" && <Bills data={data} addBill={openNewBill} showHistory={() => changeSection("Bill history")} editBill={openEditBill} markBillPaid={markBillPaid} deleteBill={deleteBill} />}
          {section === "Bill history" && <BillHistory data={data} showBills={() => changeSection("Bills & subscriptions")} editBill={openEditBill} markBillPaid={markBillPaid} deleteBill={deleteBill} />}
          {section === "Reports" && <Reports categoryData={categoryData} chartData={chartData} period={period} setPeriod={setPeriod} income={income} expenses={expenses} exportCsv={exportCsv} />}
          {section === "About" && <About changeSection={changeSection} />}
          {section === "Contact" && profile && <Contact profile={profile} />}
        </div>
      </main>
      {modal && <ModalDialog title={modal === "transaction" ? editing?.id ? "Edit transaction" : "Add transaction" : modal === "goal" ? goalTarget ? "Edit goal" : "Create a savings goal" : modal === "bill" ? billTarget ? "Edit recurring payment" : "Add a recurring bill" : modal === "contribute" ? `Add to ${goalTarget?.name}` : modal === "editSaved" ? `Edit saved amount for ${goalTarget?.name}` : modal === "budget" ? "Add a category budget" : modal === "profile" ? "Your profile" : modal === "settings" ? "Settings" : modal === "loveLetter" ? "Karthik - Love letter ❤️" : modal === "backupExport" ? "Create encrypted backup" : modal === "backupRestore" ? "Restore from backup" : "Notifications"} onClose={closeModal} className={modal === "notifications" ? "notification-modal" : modal === "loveLetter" ? "love-letter-modal" : modal === "backupExport" || modal === "backupRestore" ? "backup-modal" : ""}>
        {modal === "transaction" && <TransactionForm editing={editing} onSubmit={saveTransaction} onCancel={closeModal} error={formError} />}
        {modal === "goal" && <GoalForm goal={goalTarget} onSubmit={saveGoal} onCancel={closeModal} error={formError} />}
        {modal === "bill" && <BillForm bill={billTarget} onSubmit={saveBill} onCancel={closeModal} error={formError} />}
        {modal === "contribute" && <ContributionForm onSubmit={contribute} onCancel={closeModal} error={formError} />}
        {modal === "editSaved" && <SavedAmountForm goal={goalTarget} onSubmit={editSavedAmount} onCancel={closeModal} error={formError} />}
        {modal === "budget" && <BudgetForm budgets={data.budgets} onSubmit={saveBudget} onCancel={closeModal} error={formError} />}
        {modal === "profile" && profile && <ProfileForm profile={profile} onSave={handleProfileSave} onCancel={closeModal} error={formError} />}
        {modal === "settings" && <SettingsForm settings={settings} onSave={handleSettingsSave} onCancel={closeModal} onClearData={clearFinancialData} onExportBackup={() => setModal("backupExport")} onRestoreBackup={() => setModal("backupRestore")} onChangePin={handlePinChange} error={formError} />}
        {modal === "backupExport" && <BackupForm mode="export" contents={{ financeData: data, profile, settings, readNotificationIds }} onCancel={closeModal} onRestore={handleBackupRestore} onExportComplete={() => { setModal(null); showNotice("Encrypted backup downloaded"); }} />}
        {modal === "backupRestore" && <BackupForm mode="restore" contents={{ financeData: data, profile, settings, readNotificationIds }} onCancel={closeModal} onRestore={handleBackupRestore} />}
        {modal === "notifications" && <NotificationsPanel items={notifications} readIds={readNotificationIds} onOpen={activateNotification} onReadAll={markAllNotificationsRead} onSettings={() => openModal("settings")} />}
        {modal === "loveLetter" && <LoveLetter />}
      </ModalDialog>}
      {confirmation && <ConfirmDialog confirmation={confirmation} onCancel={() => setConfirmation(null)} onConfirm={() => { confirmation.onConfirm(); setConfirmation(null); }} />}
      {notice && <div className="toast" role="status" aria-live="polite"><Check size={16} />{notice}<button aria-label="Dismiss notification" onClick={dismissNotice}><X size={14} /></button></div>}
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-actions">{action}</div>}</div>;
}

function About({ changeSection }: { changeSection: (section: Section) => void }) {
  const guides: { title: string; description: string; icon: typeof Wallet; section: Section; action: string }[] = [
    { title: "Transactions", description: "Record income and expenses with a category, date, and payment method. Search, filter, edit, and export your records.", icon: ArrowDownLeft, section: "Transactions", action: "View transactions" },
    { title: "Budgets", description: "Set monthly spending limits by category and see how recorded expenses compare with each budget.", icon: Wallet, section: "Budgets", action: "Manage budgets" },
    { title: "Savings goals", description: "Choose a target and date, add contributions as you save, or use the pencil by the saved total to correct it.", icon: Target, section: "Goals", action: "Manage goals" },
    { title: "Bills & subscriptions", description: "Keep track of recurring bills and due dates. Marking a bill paid records an expense here; it does not make a payment.", icon: CalendarDays, section: "Bills & subscriptions", action: "View bills" },
    { title: "Reports", description: "Review income, expenses, net savings, and spending categories over time. You can export a report as a CSV.", icon: FileText, section: "Reports", action: "Explore reports" },
  ];

  return <>
    <PageHeading eyebrow="GETTING STARTED" title="About Finora" description="A simple workspace for keeping your personal finances in focus." />
    <section className="panel about-intro">
      <div className="about-intro-icon"><Info size={22} /></div>
      <div><h2>See your money more clearly.</h2><p>Use Finora to keep track of everyday income and expenses, plan monthly budgets, monitor savings goals, and stay aware of upcoming bills—all from one place.</p></div>
    </section>
    <div className="about-guide-heading"><h2>How to use Finora</h2><p>Pick a section to get started or learn more about what it does.</p></div>
    <div className="about-guide-grid">
      {guides.map(({ title, description, icon: Icon, section, action }) => <article className="panel about-guide-card" key={title}>
        <div className="about-guide-icon"><Icon size={17} /></div>
        <h3>{title}</h3>
        <p>{description}</p>
        <button className="plain-link" onClick={() => changeSection(section)}>{action} <ArrowUpRight size={13} /></button>
      </article>)}
    </div>
    <div className="info-note about-safety-note"><ShieldCheck size={17} /><span><strong>Your data stays in this browser.</strong> Finora does not connect to your bank, move money, or automatically pay bills. Use Settings → Backup & restore to export or restore an encrypted backup.</span></div>
  </>;
}

function Contact({ profile }: { profile: UserProfile }) {
  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const topic = String(formData.get("topic") ?? "Question");
    const message = String(formData.get("message") ?? "").trim();
    window.location.href = createContactMailto({ name, email, topic, message });
  };

  return <>
    <PageHeading eyebrow="GET IN TOUCH" title="Contact" description="Share a question, report a problem, or suggest an improvement." />
    <div className="contact-layout">
      <section className="panel contact-form-panel">
        <div className="contact-panel-heading"><div className="contact-panel-icon"><Mail size={19} /></div><div><h2>Send a message</h2><p>Your note will be prepared in your email app.</p></div></div>
        <form className="contact-form" onSubmit={sendMessage}>
          <div className="form-grid">
            <label className="form-label">Your name<input name="name" autoComplete="name" required maxLength={80} defaultValue={profile.fullName} /></label>
            <label className="form-label">Your email<input name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={profile.email} /></label>
            <label className="form-label full-field">What is this about?<select name="topic" defaultValue="Question"><option>Question</option><option>Suggestion</option><option>Bug report</option><option>Other</option></select></label>
          </div>
          <label className="form-label">Message<textarea name="message" required minLength={10} maxLength={5000} rows={7} placeholder="Tell us how we can help..." /></label>
          <div className="contact-form-footer"><p>This opens a draft for you to review and send. Your financial data is never included.</p><button className="button button-primary" type="submit"><Send size={15} /> Open email draft</button></div>
        </form>
      </section>
    </div>
  </>;
}

function Overview({ data, profileName, income, expenses, balance, saved, budgetSpend, budgetTotal, categoryData, chartData, period, setPeriod, changeSection, addTransaction, markBillPaid }: {
  profileName: string;
  data: FinanceData; income: number; expenses: number; balance: number; saved: number; budgetSpend: number; budgetTotal: number;
  categoryData: { name: string; value: number }[]; chartData: { label: string; income: number; expenses: number }[]; period: Period;
 setPeriod: (period: Period) => void; changeSection: (section: Section) => void; addTransaction: (type?: "income" | "expense") => void; markBillPaid: (bill: Bill, due: string) => void;
}) {
  const monthKey = currentMonthKey();
 const today = localDateKey();
 const billOccurrences = data.bills.flatMap((bill) => getBillOccurrences(bill).map((occurrence) => ({ bill, occurrence })));
 const upcoming = billOccurrences.filter(({ occurrence }) => !occurrence.paid && occurrence.due >= today)
   .sort((a, b) => a.occurrence.due.localeCompare(b.occurrence.due)).slice(0, 3);
 const overdue = billOccurrences.filter(({ occurrence }) => !occurrence.paid && occurrence.due < today)
   .sort((a, b) => a.occurrence.due.localeCompare(b.occurrence.due));
  const recent = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const percentage = budgetTotal ? Math.min(Math.round(budgetSpend / budgetTotal * 100), 100) : 0;
  const selectedNet = chartData.reduce((sum, item) => sum + item.income - item.expenses, 0);
  const todayLabel = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toUpperCase();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return <>
    <PageHeading eyebrow={todayLabel} title={`${greeting}, ${profileName.trim().split(/\s+/)[0]}`} description="Here’s what’s happening with your money." action={<><button className="button button-outline" onClick={() => addTransaction("income")}><Plus size={16} /> Add income</button><button className="button button-primary" onClick={() => addTransaction("expense")}><Plus size={16} /> Add expense</button></>} />
    <div className="summary-grid">
      <div className="summary-card balance-card"><div className="card-label">Net recorded cash flow <span className="label-icon"><Wallet size={16} /></span></div><div className="metric-value">{formatMoney(balance)}</div><div className="metric-foot"><span>Income minus expenses recorded</span></div></div>
      <SummaryCard title="Income this month" value={formatMoney(income)} icon={ArrowDownLeft} color="green" foot="Across all sources" />
      <SummaryCard title="Expenses this month" value={formatMoney(expenses)} icon={ArrowUpRight} color="orange" foot={monthExpenseCount(data)} />
      <SummaryCard title="Total saved" value={formatMoney(saved)} icon={HandCoins} color="violet" foot="Across your goals" />
    </div>
    <div className="dashboard-grid">
      <section className="panel trend-panel">
        <div className="panel-heading"><div><h2>Cash flow</h2><p>Income vs. expenses over time</p></div><div className="segmented">{(["Week", "Month", "Quarter", "Year"] as Period[]).map((value) => <button key={value} className={period === value ? "selected" : ""} onClick={() => setPeriod(value)}>{value}</button>)}</div></div>
        <div className="chart-key"><span><i className="key-dot income-dot" /> Income</span><span><i className="key-dot expense-dot" /> Expenses</span></div>
        <div className="cash-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2dbb86" stopOpacity={0.17} /><stop offset="100%" stopColor="#2dbb86" stopOpacity={0} /></linearGradient><linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8797eb" stopOpacity={0.15} /><stop offset="100%" stopColor="#8797eb" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={(value) => value >= 1000 ? `${value / 1000}k` : value} /><Tooltip formatter={(value) => formatMoney(Number(value))} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--text)" }} /><Area type="monotone" dataKey="income" name="Income" stroke="#29b786" strokeWidth={2.5} fill="url(#incomeFill)" activeDot={{ r: 4 }} /><Area type="monotone" dataKey="expenses" name="Expenses" stroke="#8898ed" strokeWidth={2.5} fill="url(#expenseFill)" activeDot={{ r: 4 }} /></AreaChart></ResponsiveContainer></div>
        <div className="chart-summary"><div><span>Net cash flow · selected period</span><strong className={selectedNet >= 0 ? "text-green" : "text-red"}>{formatMoney(selectedNet)}</strong></div><div className="chart-summary-note"><span className="trend-badge">{selectedNet >= 0 ? "Net positive" : "Net negative"}</span><span>Based on recorded transactions in the chart</span></div></div>
      </section>
      <section className="panel budget-panel">
        <div className="panel-heading"><div><h2>Monthly budget</h2><p>Your spending plan at a glance</p></div><button className="plain-link" onClick={() => changeSection("Budgets")}>View budgets <ArrowUpRight size={14} /></button></div>
        <div className="budget-total"><div><span>Spent so far</span><strong>{formatMoney(budgetSpend)}</strong></div><div className="budget-limit">of {formatMoney(budgetTotal)}</div></div>
        <div className="progress-track budget-progress"><span style={{ width: `${percentage}%` }} /></div>
        <div className="budget-progress-label"><span>{percentage}% used</span><strong>{formatMoney(Math.max(0, budgetTotal - budgetSpend))} left</strong></div>
        <div className="budget-list">{data.budgets.slice(0, 4).map((budget, index) => {
          const spent = data.transactions.filter((item) => item.type === "expense" && item.category === budget.category && item.date.startsWith(monthKey)).reduce((sum, item) => sum + item.amount, 0);
          const width = Math.min(spent / budget.limit * 100, 100);
          return <div className="budget-row" key={budget.category}><div className="budget-row-top"><div><i className="category-dot" style={{ background: colors[index % colors.length] }} />{budget.category}</div><span>{formatMoney(spent)} <em>/ {formatMoney(budget.limit)}</em></span></div><div className="progress-track small-progress"><span style={{ width: `${width}%`, background: width >= 90 ? "#e76d75" : colors[index % colors.length] }} /></div></div>;
        })}</div>
      </section>
      <section className="panel spending-panel">
        <div className="panel-heading"><div><h2>Spending breakdown</h2><p>Where your money went this month</p></div><button className="icon-btn small-icon-btn" onClick={() => changeSection("Reports")} aria-label="View spending report"><Ellipsis size={18} /></button></div>
        {categoryData.length ? <div className="spending-content"><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius="74%" outerRadius="92%" paddingAngle={3} stroke="none">{categoryData.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value) => formatMoney(Number(value))} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10 }} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{formatMoney(expenses, true)}</strong><span>Total spent</span></div></div><div className="category-legend">{categoryData.slice(0, 5).map((item, index) => <div key={item.name}><span><i className="category-dot" style={{ background: colors[index % colors.length] }} />{item.name}</span><strong>{formatMoney(item.value)}</strong></div>)}</div></div> : <EmptyState text="Add expenses to see your spending breakdown." />}
      </section>
      <section className="panel recent-panel">
        <div className="panel-heading"><div><h2>Recent transactions</h2><p>Your latest money movements</p></div><button className="plain-link" onClick={() => changeSection("Transactions")}>See all <ArrowUpRight size={14} /></button></div>
        <TransactionList rows={recent} compact />
      </section>
      <section className="panel bills-panel">
        <div className="panel-heading"><div><h2>Upcoming bills</h2><p>Stay ahead of what’s due</p></div><button className="plain-link" onClick={() => changeSection("Bills & subscriptions")}>View all <ArrowUpRight size={14} /></button></div>
        {upcoming.length ? <div className="upcoming-list">{upcoming.map(({ bill, occurrence }) => <div className="upcoming-row" key={`${bill.id}-${occurrence.due}`}><div className="bill-calendar"><span>{new Date(`${occurrence.due}T00:00:00`).toLocaleDateString("en", { month: "short" })}</span><strong>{new Date(`${occurrence.due}T00:00:00`).getDate()}</strong></div><div className="upcoming-name"><strong>{bill.name}</strong><span>{bill.frequency} · {bill.category}</span></div><div className="upcoming-amount"><strong>{formatMoney(bill.amount)}</strong><button onClick={() => markBillPaid(bill, occurrence.due)}>Mark paid</button></div></div>)}</div> : <EmptyState text="No upcoming bills. Add one to keep track." />}
        {overdue.length > 0 && <div className="overdue-bills-preview"><h3>Overdue</h3><div className="upcoming-list">{overdue.slice(0, 3).map(({ bill, occurrence }) => <div className="upcoming-row overdue-preview-row" key={`${bill.id}-${occurrence.due}`}><div className="bill-calendar"><span>{new Date(`${occurrence.due}T00:00:00`).toLocaleDateString("en", { month: "short" })}</span><strong>{new Date(`${occurrence.due}T00:00:00`).getDate()}</strong></div><div className="upcoming-name"><strong>{bill.name}</strong><span>{bill.frequency} · {bill.category}</span></div><div className="upcoming-amount"><strong>{formatMoney(bill.amount)}</strong><button onClick={() => markBillPaid(bill, occurrence.due)}>Mark paid</button></div></div>)}</div></div>}
      </section>
      <section className="panel goal-panel">
        <div className="panel-heading"><div><h2>Savings goals</h2><p>You're making great progress</p></div><button className="plain-link" onClick={() => changeSection("Goals")}>View goals <ArrowUpRight size={14} /></button></div>
        <div className="goals-preview">{data.goals.slice(0, 2).map((goal, index) => <div className="goal-preview" key={goal.id}><div className="goal-icon" style={{ background: index ? "#fff3e5" : "#eaf8f1", color: index ? "#e3a14c" : "#2ca978" }}>{index ? <Zap size={17} /> : <ShieldCheck size={17} />}</div><div className="goal-preview-body"><div className="goal-preview-top"><strong>{goal.name}</strong><span>{Math.min(Math.round(goal.saved / goal.target * 100), 100)}%</span></div><div className="progress-track small-progress"><span style={{ width: `${Math.min(goal.saved / goal.target * 100, 100)}%`, background: index ? "#e9ab5d" : "#29b786" }} /></div><div className="goal-preview-bottom"><span>{formatMoney(goal.saved)} saved</span><span>of {formatMoney(goal.target)}</span></div></div></div>)}</div>
      </section>
    </div>
  </>;
}

function monthExpenseCount(data: FinanceData) {
  const monthKey = currentMonthKey();
  const count = data.transactions.filter((item) => item.type === "expense" && item.date.startsWith(monthKey)).length;
  return `${count} transaction${count === 1 ? "" : "s"}`;
}

function SummaryCard({ title, value, icon: Icon, color, foot }: { title: string; value: string; icon: typeof Wallet; color: string; foot: string }) {
  return <div className="summary-card"><div className="card-label">{title}<span className={`label-icon ${color}`}><Icon size={16} /></span></div><div className="metric-value">{value}</div><div className="metric-foot"><span>{foot}</span></div></div>;
}

function TransactionList({ rows, compact = false }: { rows: Transaction[]; compact?: boolean }) {
  return <div className={`transaction-list ${compact ? "compact-list" : ""}`}>
    {rows.length ? rows.map((item, index) => <div className="transaction-row" key={item.id}>
      <div className={`transaction-icon icon-${index % 5}`}>{item.type === "income" ? <ArrowDownLeft size={17} /> : item.category.includes("Food") ? <span>🍽</span> : item.category.includes("Rent") ? <House size={16} /> : item.category.includes("Transport") ? <span>↗</span> : <CreditCard size={16} />}</div>
      <div className="transaction-details"><strong>{item.name}</strong><span>{item.category} <i /> {formatDate(item.date)}</span></div>
      <strong className={`transaction-amount ${item.type === "income" ? "positive" : ""}`}>{item.type === "income" ? "+" : "−"}{formatMoney(item.amount)}</strong>
    </div>) : <EmptyState text="No transactions found." />}
  </div>;
}

function Transactions({ rows, filterType, setFilterType, addTransaction, editTransaction, deleteTransaction, exportCsv }: {
  rows: Transaction[]; filterType: string; setFilterType: (value: string) => void; addTransaction: (type?: "income" | "expense") => void;
  editTransaction: (item: Transaction) => void; deleteTransaction: (id: string) => void; exportCsv: () => void;
}) {
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [amountOperator, setAmountOperator] = useState<"any" | "greater" | "less">("any");
  const [amountThreshold, setAmountThreshold] = useState("");
  const amountValue = Number(amountThreshold);
  const hasAmountFilter = amountOperator !== "any" && amountThreshold !== "" && Number.isFinite(amountValue);
  const activeFilterCount = Number(Boolean(dateFrom || dateTo)) + Number(hasAmountFilter);
  const filteredRows = rows.filter((item) =>
    (!dateFrom || item.date >= dateFrom)
    && (!dateTo || item.date <= dateTo)
    && (!hasAmountFilter || (amountOperator === "greater" ? item.amount > amountValue : item.amount < amountValue)),
  );
  useEffect(() => setPage(1), [rows, dateFrom, dateTo, amountOperator, amountThreshold]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
  const clearFilters = () => {
    setDateFrom("");
    setDateTo("");
    setAmountOperator("any");
    setAmountThreshold("");
    setFilterType("All");
  };
  return <>
    <PageHeading eyebrow="YOUR MONEY ACTIVITY" title="Transactions" description="Every rupee, accounted for." action={<><button className="button button-outline" onClick={exportCsv}><Download size={16} /> Export CSV</button><button className="button button-primary" onClick={() => addTransaction()}><Plus size={16} /> Add transaction</button></>} />
    <div className="panel transactions-panel">
      <div className="table-toolbar">
        <div className="filter-chips">
          <button type="button" className={`filter-trigger ${filtersOpen ? "filter-trigger-open" : ""}`} aria-expanded={filtersOpen} aria-controls="transaction-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            <Filter size={15} /><span>Filters</span>{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
          </button>
          {["All", "Income", "Expense"].map((item) => <button type="button" key={item} className={filterType === item ? "chip-active" : ""} aria-pressed={filterType === item} onClick={() => setFilterType(item)}>{item}</button>)}
        </div>
        <span className="result-count">{filteredRows.length} transactions</span>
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
          <label className="transaction-filter-field amount-filter-field">
            <span>Amount</span>
            <div className="amount-filter-controls">
              <select aria-label="Amount comparison" value={amountOperator} onChange={(event) => {
                const value = event.currentTarget.value;
                const operator = value === "greater" || value === "less" ? value : "any";
                setAmountOperator(operator);
                if (operator === "any") setAmountThreshold("");
              }}>
                <option value="any">Any amount</option>
                <option value="greater">Greater than</option>
                <option value="less">Less than</option>
              </select>
              <input aria-label="Amount threshold in rupees" type="number" min="0" step="0.01" value={amountThreshold} disabled={amountOperator === "any"} placeholder="₹ Amount" onChange={(event) => setAmountThreshold(event.target.value)} />
            </div>
          </label>
        </div>
        <div className="transaction-filter-actions">
          <span>Date and amount filters combine.</span>
          <button type="button" className="plain-link" onClick={clearFilters} disabled={activeFilterCount === 0 && filterType === "All" && amountOperator === "any" && amountThreshold === ""}>Clear filters</button>
        </div>
      </div>}
      {filteredRows.length ? <><div className="transactions-table-wrap"><table className="transactions-table"><thead><tr><th>TRANSACTION</th><th>CATEGORY</th><th>DATE</th><th>PAYMENT METHOD</th><th>AMOUNT</th><th /></tr></thead><tbody>{pageRows.map((item, index) => <tr key={item.id}><td><div className="table-name"><div className={`transaction-icon icon-${index % 5}`}>{item.type === "income" ? <ArrowDownLeft size={16} /> : <CreditCard size={15} />}</div><div><strong>{item.name}</strong><span>{item.note || (item.type === "income" ? "Income" : "Expense")}</span></div></div></td><td><span className="category-pill">{item.category}</span></td><td>{formatDate(item.date)}</td><td>{item.method}</td><td className={`table-amount ${item.type === "income" ? "positive" : ""}`}>{item.type === "income" ? "+" : "−"}{formatMoney(item.amount)}</td><td><div className="row-actions"><button title="Edit transaction" aria-label={`Edit ${item.name}`} onClick={() => editTransaction(item)}><Pencil size={15} /></button><button title="Delete transaction" aria-label={`Delete ${item.name}`} onClick={() => deleteTransaction(item.id)}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing {Math.min((page - 1) * pageSize + 1, filteredRows.length)}–{Math.min(page * pageSize, filteredRows.length)} of {filteredRows.length}</span><div><button aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /></button><span>Page {page} of {pageCount}</span><button aria-label="Next page" disabled={page === pageCount} onClick={() => setPage(page + 1)}><ChevronRight size={15} /></button></div></div></> : <EmptyState text="No transactions match your search." />}
    </div>
  </>;
}

function Budgets({ data, monthTransactions, persist, onAdd, onDelete }: { data: FinanceData; monthTransactions: Transaction[]; persist: (data: FinanceData, message?: string) => void; onAdd: () => void; onDelete: (category: string) => void }) {
  const spentFor = (category: string) => monthTransactions.filter((item) => item.type === "expense" && item.category === category).reduce((sum, item) => sum + item.amount, 0);
  const updateLimit = (category: string, value: string) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return;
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
      return <div className="panel category-budget-card" key={budget.category}><div className="category-budget-header"><div className="category-budget-icon" style={{ color: colors[index % colors.length], background: `${colors[index % colors.length]}18` }}><Wallet size={18} /></div><button className="icon-btn small-icon-btn" aria-label={`Remove ${budget.category} budget`} onClick={() => onDelete(budget.category)}><Trash2 size={16} /></button></div><h3>{budget.category}</h3><div className="category-budget-values"><strong>{formatMoney(spent)}</strong><span>of {formatMoney(budget.limit)}</span></div><div className="progress-track budget-progress"><span style={{ width: `${Math.min(percentage, 100)}%`, background: percentage >= 100 ? "#e76d75" : colors[index % colors.length] }} /></div><div className={`budget-status ${percentage >= 90 ? "status-alert" : ""}`}><span>{percentage}% used</span><span>{overBudget ? `${formatMoney(amountOver)} over budget` : atLimit ? "Budget limit reached" : `${formatMoney(Math.max(0, budget.limit - spent))} remaining`}</span></div>{atLimit && <div className="budget-overrun-warning" role="alert"><AlertTriangle size={14} aria-hidden="true" /><span>{overBudget ? <><strong>Budget exceeded by {formatMoney(amountOver)}.</strong> Review spending or adjust the monthly limit.</> : <><strong>You’ve reached your monthly budget limit.</strong> No budget remains; additional spending will exceed it.</>}</span></div>}<label className="limit-edit">Monthly limit <span><span>₹</span><input aria-label={`${budget.category} monthly limit`} type="number" defaultValue={budget.limit} onBlur={(event) => updateLimit(budget.category, event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></span></label></div>;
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
  const percentage = Math.min(Math.round(goal.saved / goal.target * 100), 100);
  const remaining = Math.max(goal.target - goal.saved, 0);
  const months = Math.max(1, Math.ceil((new Date(`${goal.due}T00:00:00`).getTime() - Date.now()) / (30 * 86400000)));
  const completed = goal.saved >= goal.target;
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
      {completed ? <><PartyPopper size={15} /><span><strong>Goal reached!</strong> You made it happen.</span></> : <><Sparkles size={15} /><span>Save <strong>{formatMoney(Math.ceil(remaining / months))}/mo</strong> to stay on track</span></>}
      {celebrating && <span className="goal-confetti" aria-hidden="true">{Array.from({ length: 12 }, (_, piece) => <span key={piece} />)}</span>}
    </div>
    <div className="goal-actions">
      {!showCompleted && <button className="button button-primary" onClick={() => { setGoalTarget(goal); setModal("contribute"); }}><Plus size={15} /> Add money</button>}
      <button className="button button-outline" onClick={() => { setGoalTarget(goal); setModal("goal"); }}>Edit goal</button>
    </div>
  </div>;
}

type BillOccurrenceRow = { bill: Bill; occurrence: BillOccurrence };

function BillOccurrenceList({ rows, editBill, markBillPaid, deleteBill, showManagementActions = true }: {
  rows: BillOccurrenceRow[];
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
    return <div className="bill-item" key={`${bill.id}-${occurrence.due}`}>
      <div className="bill-calendar"><span>{new Date(`${occurrence.due}T00:00:00`).toLocaleDateString("en", { month: "short" })}</span><strong>{new Date(`${occurrence.due}T00:00:00`).getDate()}</strong></div>
      <div className="bill-main"><strong>{bill.name}</strong><span>{bill.category} · {bill.frequency}</span><span className={`mobile-bill-status ${statusClass}`}>{status}</span></div>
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
        {overdueRows.length > 0 && <section className="bill-occurrence-group overdue-occurrence-group"><h3>Overdue ({overdueRows.length})</h3><BillOccurrenceList rows={overdueRows} editBill={editBill} markBillPaid={markBillPaid} deleteBill={deleteBill} /></section>}
        {upcomingRows.length > 0 && <section className="bill-occurrence-group"><h3>Upcoming ({upcomingRows.length})</h3><BillOccurrenceList rows={upcomingRows} editBill={editBill} markBillPaid={markBillPaid} deleteBill={deleteBill} /></section>}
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
      {paidRows.length ? <BillOccurrenceList rows={paidRows} editBill={editBill} markBillPaid={markBillPaid} deleteBill={deleteBill} showManagementActions={false} /> : <EmptyState text="Paid bill history will appear here." />}
    </div>
  </>;
}

function Reports({ categoryData, chartData, period, setPeriod, income, expenses, exportCsv }: { categoryData: { name: string; value: number }[]; chartData: { label: string; income: number; expenses: number }[]; period: Period; setPeriod: (period: Period) => void; income: number; expenses: number; exportCsv: () => void }) {
  return <>
    <PageHeading eyebrow="YOUR FINANCIAL PICTURE" title="Reports & insights" description="Understand your habits and spot the trends." action={<button className="button button-outline" onClick={exportCsv}><Download size={16} /> Export report</button>} />
    <div className="report-stat-grid"><div className="panel report-stat"><span>Income this month</span><strong className="text-green">{formatMoney(income)}</strong><small>Recorded income</small></div><div className="panel report-stat"><span>Expenses this month</span><strong>{formatMoney(expenses)}</strong><small>Recorded expenses</small></div><div className="panel report-stat"><span>Net savings this month</span><strong className={income - expenses >= 0 ? "text-green" : "text-red"}>{formatMoney(income - expenses)}</strong><small>{income - expenses >= 0 ? "You're spending within your means" : "Expenses are higher than income"}</small></div></div>
    <div className="reports-grid"><section className="panel report-chart-panel"><div className="panel-heading"><div><h2>Income & expenses</h2><p>Compare your cash flow over time</p></div><div className="segmented">{(["Week", "Month", "Quarter", "Year"] as Period[]).map((value) => <button key={value} className={period === value ? "selected" : ""} onClick={() => setPeriod(value)}>{value}</button>)}</div></div><div className="report-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={(value) => value >= 1000 ? `${value / 1000}k` : value} /><Tooltip formatter={(value) => formatMoney(Number(value))} /><Area type="monotone" dataKey="income" name="Income" stroke="#29b786" strokeWidth={2.5} fill="#29b78622" /><Area type="monotone" dataKey="expenses" name="Expenses" stroke="#8898ed" strokeWidth={2.5} fill="#8898ed22" /></AreaChart></ResponsiveContainer></div></section>
      <section className="panel report-category-panel"><div className="panel-heading"><div><h2>Top spending categories</h2><p>Expense distribution this month</p></div></div>{categoryData.length ? <div className="report-category-list">{categoryData.map((item, index) => <div className="report-category-row" key={item.name}><div><i className="category-dot" style={{ background: colors[index % colors.length] }} /><span>{item.name}</span></div><div className="report-category-amount"><strong>{formatMoney(item.value)}</strong><span>{expenses ? Math.round(item.value / expenses * 100) : 0}%</span></div></div>)}</div> : <EmptyState text="Your category insights will show here." />}</section></div>
    <div className="info-note"><Sparkles size={17} /><span><strong>Insights use your recorded data.</strong> This workspace does not use AI or connect to financial institutions; no figures are estimated from outside your entries.</span></div>
  </>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><div><FileText size={18} /></div><span>{text}</span></div>;
}

function ModalDialog({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: React.ReactNode; className?: string }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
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
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    );
    firstFocusable?.focus();
    return () => previouslyFocused?.focus();
  }, []);

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div ref={dialogRef} className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>{children}</div></div>;
}

function FormError({ children }: { children: string }) {
  return children ? <p className="form-error" role="alert">{children}</p> : null;
}

function TransactionForm({ editing, onSubmit, onCancel, error }: { editing: Transaction | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  const [type, setType] = useState<Transaction["type"]>(editing?.type || "expense");
  const defaultCategory = categories[type].includes(editing?.category || "") ? editing?.category : categories[type][0];
  const [selectedCategory, setSelectedCategory] = useState(defaultCategory);
  const changeType = (next: Transaction["type"]) => {
    setType(next);
    setSelectedCategory(categories[next][0]);
  };
  return <form className="modal-form" onSubmit={onSubmit}><label className="form-label">Type<div className="type-toggle"><label><input type="radio" name="type" value="expense" checked={type === "expense"} onChange={() => changeType("expense")} /> Expense</label><label><input type="radio" name="type" value="income" checked={type === "income"} onChange={() => changeType("income")} /> Income</label></div></label><div className="form-grid"><label className="form-label full-field">Name<input required name="name" maxLength={160} placeholder="e.g. Grocery shopping" defaultValue={editing?.name} autoFocus /></label><label className="form-label">Amount (₹)<input required min="0.01" step="0.01" name="amount" type="number" placeholder="0.00" defaultValue={editing?.amount || ""} /></label><label className="form-label">Date<input required name="date" type="date" defaultValue={editing?.date || localDateKey()} /></label><label className="form-label">Category<select name="category" value={selectedCategory} onChange={(event) => setSelectedCategory(event.currentTarget.value)}>{categories[type].map((item) => <option key={item}>{item}</option>)}</select></label><label className="form-label">Payment method<select name="method" defaultValue={editing?.method || "UPI"}>{["UPI", "Cash", "Debit card", "Credit card", "Bank transfer"].map((item) => <option key={item}>{item}</option>)}</select></label><label className="form-label full-field">Notes <span className="optional">(optional)</span><input name="note" maxLength={2000} placeholder="Add a note..." defaultValue={editing?.note} /></label></div><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">{editing?.id ? "Save changes" : "Add transaction"}</button></div></form>;
}

function GoalForm({ goal, onSubmit, onCancel, error }: { goal: SavingsGoal | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><label className="form-label full-field">Goal name<input name="name" required maxLength={100} placeholder="e.g. Emergency fund" defaultValue={goal?.name} autoFocus /></label><label className="form-label full-field">Target amount (₹)<input name="target" required min="0.01" type="number" step="0.01" placeholder="100000" defaultValue={goal?.target || ""} /></label><label className="form-label full-field">Target date<input name="due" required type="date" defaultValue={goal?.due || ""} /></label></div><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">{goal ? "Save goal" : "Create goal"}</button></div></form>;
}

function BillForm({ bill, onSubmit, onCancel, error }: { bill: Bill | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  const nextDue = bill && getBillOccurrences(bill).find((occurrence) => occurrence.due >= localDateKey() && !occurrence.paid)?.due;
  const customMonths = /^Every (\d+) months?$/i.exec(bill?.frequency || "")?.[1] || "1";
  const [frequency, setFrequency] = useState(getBillFrequencyMonths(bill?.frequency || "") !== null && !["Monthly", "Quarterly", "Yearly"].includes(bill?.frequency || "") ? "Custom" : bill?.frequency || "Monthly");
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><label className="form-label full-field">Bill or subscription<input name="name" required maxLength={160} placeholder="e.g. Home internet" defaultValue={bill?.name} autoFocus /></label><label className="form-label">Amount (₹)<input name="amount" required min="0.01" step="0.01" type="number" placeholder="0.00" defaultValue={bill?.amount || ""} /></label><label className="form-label">Next due date<input name="due" required type="date" defaultValue={nextDue || bill?.due || localDateKey()} /></label><label className="form-label">Category<select name="category" defaultValue={bill?.category || "Utilities"}>{["Housing", "Utilities", "Insurance", "Entertainment", "Loan / EMI", "Other"].map((item) => <option key={item}>{item}</option>)}</select></label><label className="form-label">Frequency<select name="frequency" value={frequency} onChange={(event) => setFrequency(event.currentTarget.value)}>{["Monthly", "Weekly", "Quarterly", "Yearly"].map((item) => <option key={item}>{item}</option>)}<option value="Custom">Custom (months)</option></select></label>{frequency === "Custom" && <label className="form-label">Repeat every (months)<input name="customMonths" required min="1" step="1" type="number" defaultValue={customMonths} /></label>}</div><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">{bill ? "Save changes" : "Add bill"}</button></div></form>;
}

function ContributionForm({ onSubmit, onCancel, error }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  return <form className="modal-form" onSubmit={onSubmit}><label className="form-label">Contribution amount (₹)<input name="amount" required min="0.01" step="0.01" type="number" placeholder="0.00" autoFocus /></label><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit"><Plus size={15} /> Record contribution</button></div></form>;
}

function SavedAmountForm({ goal, onSubmit, onCancel, error }: { goal: SavingsGoal | null; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  return <form className="modal-form" onSubmit={onSubmit}><label className="form-label">Total saved amount (₹)<input name="amount" required min="0" step="0.01" type="number" placeholder="0.00" defaultValue={goal?.saved ?? ""} autoFocus /></label><FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">Save amount</button></div></form>;
}

function BudgetForm({ budgets, onSubmit, onCancel, error }: { budgets: Budget[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onCancel: () => void; error: string }) {
  const available = categories.expense.filter((category) => !budgets.some((budget) => budget.category === category));
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><label className="form-label full-field">Expense category<select name="category" required disabled={!available.length}>{available.map((category) => <option key={category}>{category}</option>)}</select></label><label className="form-label full-field">Monthly limit (₹)<input name="amount" required min="0.01" step="0.01" type="number" placeholder="5000" /></label></div>{!available.length && <FormError>All available expense categories already have a budget.</FormError>}<FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit" disabled={!available.length}><Plus size={15} /> Add budget</button></div></form>;
}

function ProfileForm({ profile, onSave, onCancel, error, showPhoto = true }: { profile: UserProfile; onSave: (profile: UserProfile) => void; onCancel?: () => void; error: string; showPhoto?: boolean }) {
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.photoDataUrl ?? "");
  const [photoError, setPhotoError] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({
      fullName: String(values.get("fullName")).trim(),
      email: String(values.get("email")).trim(),
      phone: String(values.get("phone")).trim(),
      ...(photoDataUrl ? { photoDataUrl } : {}),
    });
  };
  const changePhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 1_000_000) {
      setPhotoError("Choose an image smaller than 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setPhotoError("Could not read that image. Try another file.");
        return;
      }
      setPhotoDataUrl(reader.result);
      setPhotoError("");
    };
    reader.onerror = () => setPhotoError("Could not read that image. Try another file.");
    reader.readAsDataURL(file);
  };
  return <form className="modal-form" onSubmit={submit}>
    {showPhoto && <div className="profile-photo-row">
      <div className="profile-photo-preview"><ProfileAvatarContents profile={{ ...profile, photoDataUrl }} /></div>
      <div className="profile-photo-actions">
        <label className="button button-outline profile-photo-upload"><Camera size={15} />{photoDataUrl ? "Change photo" : "Add photo"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={changePhoto} aria-label="Upload profile photo" /></label>
        {photoDataUrl && <button className="plain-link remove-photo" type="button" onClick={() => { setPhotoDataUrl(""); setPhotoError(""); }}>Remove photo</button>}
        <small>JPG, PNG, or WebP · up to 1 MB</small>
      </div>
    </div>}
    {showPhoto && photoError && <p className="photo-error" role="alert">{photoError}</p>}
    <label className="form-label">Full name<input name="fullName" autoComplete="name" required maxLength={80} defaultValue={profile.fullName} placeholder="Your name" autoFocus /></label>
    <label className="form-label">Email address<input name="email" autoComplete="email" required type="email" maxLength={254} defaultValue={profile.email} readOnly={Boolean(onCancel)} placeholder="you@example.com" /></label>
    <label className="form-label">Phone number <span className="optional">(optional)</span><input name="phone" autoComplete="tel" type="tel" maxLength={30} defaultValue={profile.phone} placeholder="+91 98765 43210" /></label>
    <FormError>{error}</FormError>
    <div className="modal-actions">{onCancel && <button className="button button-outline" type="button" onClick={onCancel}>Cancel</button>}<button className="button button-primary" type="submit">{onCancel ? "Save profile" : "Create my profile"}</button></div>
  </form>;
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
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (passphrase.length < 12) {
      setError("Use a passphrase with at least 12 characters.");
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
        const url = URL.createObjectURL(new Blob([serialized], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `finora-backup-${localDateKey()}.finora-backup`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      <label className="form-label">Backup passphrase<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={passphrase} onChange={(event) => setPassphrase(event.currentTarget.value)} placeholder="At least 12 characters" /></label>
      <label className="form-label">Confirm passphrase<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmationPassphrase} onChange={(event) => setConfirmationPassphrase(event.currentTarget.value)} placeholder="Enter the same passphrase again" /></label>
      <p className="settings-note">Keep this passphrase safe. Finora does not store it, and it cannot be recovered if you forget it.</p>
    </> : <>
      <p className="backup-intro">Choose a Finora encrypted backup and enter the passphrase used when it was created. Your current browser data will not change unless you confirm the restore.</p>
      <label className="form-label">Backup file<input type="file" accept=".finora-backup,application/json,.json" required onChange={(event) => { setFile(event.currentTarget.files?.[0] ?? null); setError(""); }} /></label>
      {file && <p className="backup-file-name">{file.name}</p>}
      <label className="form-label">Backup passphrase<input type="password" autoComplete="current-password" minLength={12} maxLength={128} required value={passphrase} onChange={(event) => setPassphrase(event.currentTarget.value)} placeholder="Enter your backup passphrase" /></label>
    </>}
    <FormError>{error}</FormError>
    <div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel} disabled={busy}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Working…" : mode === "export" ? <><Download size={15} /> Download backup</> : <><ShieldCheck size={15} /> Verify backup</>}</button></div>
  </form>;
}

function SettingsForm({ settings, onSave, onCancel, onClearData, onExportBackup, onRestoreBackup, onChangePin, error }: { settings: UserSettings; onSave: (settings: UserSettings) => void; onCancel: () => void; onClearData: () => void; onExportBackup: () => void; onRestoreBackup: () => void; onChangePin: (currentPin: string, nextPin: string) => Promise<boolean>; error: string }) {
  const [draft, setDraft] = useState<UserSettings>(settings || defaultSettings);
  const [pinEditorOpen, setPinEditorOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const updatePin = async () => {
    setPinError("");
    if (!/^\d{4}$/.test(currentPin)) {
      setPinError("Enter your current four-digit PIN.");
      return;
    }
    if (!/^\d{4}$/.test(nextPin)) {
      setPinError("Your new PIN must contain exactly four digits.");
      return;
    }
    if (nextPin !== confirmPin) {
      setPinError("The new PINs do not match.");
      return;
    }
    if (nextPin === currentPin) {
      setPinError("Choose a PIN different from your current one.");
      return;
    }

    setPinBusy(true);
    try {
      if (!await onChangePin(currentPin, nextPin)) {
        setPinError("Your current PIN is incorrect.");
        return;
      }
      setCurrentPin("");
      setNextPin("");
      setConfirmPin("");
      setPinEditorOpen(false);
    } catch (pinUpdateError) {
      setPinError(pinUpdateError instanceof Error ? pinUpdateError.message : "Could not update your PIN.");
    } finally {
      setPinBusy(false);
    }
  };
  return <form className="modal-form settings-form" onSubmit={(event) => { event.preventDefault(); onSave(draft); }}>
    <label className="form-label">Appearance<select value={draft.theme} onChange={(event) => setDraft({ ...draft, theme: event.currentTarget.value as UserSettings["theme"] })}><option value="light">Light mode</option><option value="dark">Dark mode</option></select></label>
    <div className="settings-group"><strong>In-app notifications</strong><label className="setting-toggle"><span><BellRing size={16} /><span><b>Bill reminders</b><small>Show bills due within the next seven days</small></span></span><input type="checkbox" checked={draft.billReminders} onChange={(event) => setDraft({ ...draft, billReminders: event.currentTarget.checked })} /></label><label className="setting-toggle"><span><Wallet size={16} /><span><b>Budget alerts</b><small>Alert at 75%, 90%, and 100% of a category limit</small></span></span><input type="checkbox" checked={draft.budgetAlerts} onChange={(event) => setDraft({ ...draft, budgetAlerts: event.currentTarget.checked })} /></label></div>
    <p className="settings-note">These preferences are saved in this browser. Finora does not send push or email notifications.</p>
    <div className="settings-security-zone"><div><strong>Security</strong><p>Change the PIN used to open this local account. Your current PIN is required.</p></div><button className="button button-outline" type="button" onClick={() => { setPinEditorOpen(!pinEditorOpen); setPinError(""); }} aria-expanded={pinEditorOpen}>Reset 4-digit PIN</button></div>
    {pinEditorOpen && <div className="settings-pin-fields" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}>
      <label className="form-label">Current PIN<input type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} value={currentPin} onChange={(event) => setCurrentPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))} /></label>
      <label className="form-label">New PIN<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={nextPin} onChange={(event) => setNextPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))} /></label>
      <label className="form-label">Confirm new PIN<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={confirmPin} onChange={(event) => setConfirmPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))} /></label>
      {pinError && <p className="settings-pin-error" role="alert">{pinError}</p>}
      <button className="button button-primary" type="button" onClick={() => void updatePin()} disabled={pinBusy}>{pinBusy ? "Updating…" : "Update PIN"}</button>
    </div>}
    <div className="settings-backup-zone"><div><strong>Backup & restore</strong><p>Export an encrypted copy or restore your data on this device.</p></div><div className="settings-backup-actions"><button className="button button-outline" type="button" onClick={onExportBackup}><Download size={14} /> Export</button><button className="button button-outline" type="button" onClick={onRestoreBackup}><Upload size={14} /> Restore</button></div></div>
    <p className="settings-note backup-scope-note">Encrypted with a passphrase you choose. Your passphrase is never saved; a forgotten passphrase cannot be recovered.</p>
    <div className="settings-danger-zone"><div><strong>Financial data</strong><p>Remove transactions, budgets, goals, and bills from this browser. Your profile and preferences stay saved.</p></div><button className="button button-danger-outline" type="button" onClick={onClearData}><Trash2 size={14} />Clear financial data</button></div>
    <FormError>{error}</FormError><div className="modal-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button><button className="button button-primary" type="submit">Save settings</button></div>
  </form>;
}

function NotificationsPanel({ items, readIds, onOpen, onReadAll, onSettings }: { items: FinanceNotification[]; readIds: string[]; onOpen: (item: FinanceNotification) => void; onReadAll: () => void; onSettings: () => void }) {
  const unreadCount = items.filter((item) => !readIds.includes(item.id)).length;
  return <div className="notifications-panel"><div className="notifications-toolbar"><span>{unreadCount ? `${unreadCount} unread` : "You're all caught up"}</span><button className="plain-link" onClick={onReadAll} disabled={!unreadCount}>Mark all read</button></div>{items.length ? <div className="notification-list">{items.map((item) => {
    const isRead = readIds.includes(item.id);
    return <button className={`notification-item ${isRead ? "read" : "unread"}`} key={item.id} onClick={() => onOpen(item)}><span className={`notification-icon ${item.kind === "love-letter" ? "love-letter-icon" : ""}`}>{item.kind === "love-letter" ? <Heart size={17} fill="currentColor" /> : item.action === "Budgets" ? <Wallet size={17} /> : <CalendarDays size={17} />}</span><span className="notification-copy"><strong>{item.title}</strong><small>{item.description}</small></span>{!isRead && <i aria-label="Unread" />}</button>;
  })}</div> : <EmptyState text="No bill or budget alerts right now." />}<div className="notification-settings"><span>Choose which alerts you see.</span><button className="plain-link" onClick={onSettings}>Notification settings <Settings size={14} /></button></div></div>;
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

function AuthScreen({ onContinue, error, dark }: {
  onContinue: (mode: "new" | "existing", email: string, pin: string, fullName: string, confirmPin: string) => void;
  error: string;
  dark: boolean;
}) {
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [email, setEmail] = useState("");
  const legacyProfile = mode === "existing" ? loadLegacyProfile(email) : null;
  return <main className={`onboarding-shell ${dark ? "dark" : ""}`}>
    <div className="onboarding-brand"><BrandLogo /><span>Personal finance, made clearer.</span></div>
    <section className="onboarding-layout">
      <div className="onboarding-copy">
        <div className="eyebrow">WELCOME TO FINORA</div>
        <h1>A calmer way to stay on top of your money.</h1>
        <p>Use your email and a 4-digit PIN to open your personal finance workspace.</p>
        <div className="onboarding-points">
          <span><Check size={16} /> Your data stays in this browser</span>
          <span><Check size={16} /> Each email has its own saved workspace</span>
          <span><Check size={16} /> Log out and return with the same email and PIN</span>
        </div>
      </div>
      <div className="panel onboarding-card">
        <div className="onboarding-card-heading">
          <div className="onboarding-icon"><UserRound size={20} /></div>
          <div><h2>{mode === "new" ? "Create your account" : "Welcome back"}</h2><p>{mode === "new" ? "Start tracking with your own workspace." : "Log in to continue to your saved data."}</p></div>
        </div>
        <div className="auth-tabs" role="tablist" aria-label="Account type">
          <button type="button" role="tab" aria-selected={mode === "new"} className={mode === "new" ? "selected" : ""} onClick={() => setMode("new")}>New user</button>
          <button type="button" role="tab" aria-selected={mode === "existing"} className={mode === "existing" ? "selected" : ""} onClick={() => setMode("existing")}>Existing user</button>
        </div>
        <form className="modal-form auth-form" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const pin = String(values.get("pin") ?? "");
          const confirmPin = String(values.get("confirmPin") ?? "");
          onContinue(mode, email, pin, String(values.get("fullName") ?? ""), confirmPin);
        }}>
          {mode === "new" && <label className="form-label">Full name<input name="fullName" autoComplete="name" required maxLength={80} placeholder="Your name" autoFocus /></label>}
          <label className="form-label">Email address<input name="email" autoComplete="email" required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.currentTarget.value)} placeholder="you@example.com" /></label>
          <label className="form-label">4-digit PIN<input name="pin" autoComplete={mode === "new" || legacyProfile ? "new-password" : "current-password"} required type="password" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} aria-describedby="pin-help" placeholder="••••" /></label>
          {(mode === "new" || legacyProfile) && <label className="form-label">Confirm 4-digit PIN<input name="confirmPin" required type="password" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} placeholder="••••" /></label>}
          {legacyProfile && <p className="legacy-account-note">An older profile with saved data was found for this email. Set a PIN to keep using that workspace.</p>}
          <p id="pin-help" className="auth-pin-help">Use a PIN you don’t use for banking. This local PIN is not an online password.</p>
          <FormError>{error}</FormError>
          <div className="modal-actions"><button className="button button-primary auth-submit" type="submit">{mode === "new" ? "Create account" : legacyProfile ? "Set PIN & open workspace" : "Log in"}</button></div>
        </form>
        <div className="onboarding-privacy"><ShieldCheck size={15} /><span>Local browser sign-in only. Your PIN verifier and financial data are stored on this device; this is not cloud authentication.</span></div>
      </div>
    </section>
    <footer className="onboarding-footer">Finora · Personal finance workspace</footer>
  </main>;
}

export default App;
