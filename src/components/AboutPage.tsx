import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Download,
  FileText,
  HardDrive,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  Settings,
  ShieldCheck,
  Target,
  Wallet,
  WifiOff,
} from "lucide-react";
import type { FinanceData } from "../types";

export type AboutNavTarget =
  | "Accounts"
  | "Transactions"
  | "Budgets"
  | "Goals"
  | "Bills & subscriptions"
  | "Reports"
  | "Contact";

type GuideItem = {
  title: string;
  tag: string;
  description: string;
  icon: typeof Wallet;
  tone: "indigo" | "mint" | "amber" | "violet" | "coral" | "teal";
  section: AboutNavTarget;
  action: string;
};

type FaqItem = {
  question: string;
  answer: string;
};

const GUIDES: GuideItem[] = [
  {
    title: "Accounts",
    tag: "Passbook & PDF",
    description:
      "Track savings, current, cash, wallets, and credit cards with live balances, inter-account transfers, running passbooks, and downloadable statements.",
    icon: Landmark,
    tone: "indigo",
    section: "Accounts",
    action: "Manage accounts",
  },
  {
    title: "Transactions",
    tag: "UPI apps & CSV",
    description:
      "Record income, expenses, and transfers with categories, optional UPI apps (GPay, PhonePe, Paytm, or custom), filters, CSV export, and receipts.",
    icon: ArrowDownLeft,
    tone: "mint",
    section: "Transactions",
    action: "View transactions",
  },
  {
    title: "Budgets",
    tag: "Monthly limits",
    description:
      "Set spending limits by category and track how recorded expenses compare each month, with early alerts when you approach a limit.",
    icon: Wallet,
    tone: "amber",
    section: "Budgets",
    action: "Manage budgets",
  },
  {
    title: "Savings goals",
    tag: "Target tracking",
    description:
      "Choose a target and deadline, add contributions as you save, or adjust the saved total anytime to keep progress accurate.",
    icon: Target,
    tone: "violet",
    section: "Goals",
    action: "Manage goals",
  },
  {
    title: "Bills & subscriptions",
    tag: "Due reminders",
    description:
      "Stay ahead of recurring payments and upcoming due dates. Marking a bill paid logs an expense locally without sending a real payment.",
    icon: CalendarDays,
    tone: "coral",
    section: "Bills & subscriptions",
    action: "View bills",
  },
  {
    title: "Reports",
    tag: "Trends & exports",
    description:
      "Review income, expenses, net savings, and category breakdowns across week, month, quarter, or year, and export CSV summaries anytime.",
    icon: FileText,
    tone: "teal",
    section: "Reports",
    action: "Explore reports",
  },
];

const SECURITY_PILLARS = [
  {
    title: "Stored only on this device",
    description:
      "Your accounts, transactions, budgets, and goals stay in this browser's local storage. Nothing is uploaded to external servers.",
    icon: HardDrive,
  },
  {
    title: "PIN & recovery protection",
    description:
      "Your 4-digit PIN and recovery answer are hashed locally using salted PBKDF2 in the browser so plaintext values are never saved.",
    icon: KeyRound,
  },
  {
    title: "Encrypted backups",
    description:
      "Export a password-protected encrypted backup anytime and restore it whenever you switch devices or clear browser data.",
    icon: Lock,
  },
];

const FAQS: FaqItem[] = [
  {
    question: "Does Finora connect to my bank or move money?",
    answer:
      "No. Finora is a local personal tracking workspace. It never asks for bank logins, does not pull live bank feeds, and marking a bill paid only records an expense inside your workspace.",
  },
  {
    question: "Do transfers between accounts count as income or expenses?",
    answer:
      "No. Transfers update the source and destination account balances on their passbooks, while staying excluded from monthly income, expense, budget, and report totals.",
  },
  {
    question: "What happens if I forget my 4-digit PIN?",
    answer:
      "Use the Forgot PIN option on the sign-in screen. You'll be asked your security recovery question (configured during welcome setup or inside Settings → Security) to set a new PIN locally.",
  },
  {
    question: "How does optional UPI app tracking work?",
    answer:
      "When you record an expense or bill payment using UPI, you can optionally tag the app you used—like GPay, PhonePe, Paytm, BHIM, Amazon Pay, Cred UPI, or add your own custom app name. It appears on receipts, passbooks, search, and CSV exports.",
  },
  {
    question: "How do I move my data to another phone or browser?",
    answer:
      "Open Settings → Data and choose Create encrypted backup to download a password-protected file. On the new device, create or open your workspace and choose Restore from backup.",
  },
];

export function AboutPage({
  data,
  onNavigate,
  onOpenSettings,
  onExportBackup,
}: {
  data: FinanceData;
  onNavigate: (section: AboutNavTarget) => void;
  onOpenSettings: () => void;
  onExportBackup: () => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const accountCount = data.accounts?.length ?? 0;
  const transactionCount = data.transactions.length;
  const activeGoalCount = data.goals.filter((goal) => goal.saved < goal.target).length;
  const billCount = data.bills.length;

  const stats = [
    { label: "Accounts", value: accountCount, target: "Accounts" as AboutNavTarget },
    { label: "Transactions", value: transactionCount, target: "Transactions" as AboutNavTarget },
    { label: "Active goals", value: activeGoalCount, target: "Goals" as AboutNavTarget },
    { label: "Recurring bills", value: billCount, target: "Bills & subscriptions" as AboutNavTarget },
  ];

  return (
    <div className="about-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">GETTING STARTED</div>
          <h1>About Finora</h1>
          <p>Everything you need to track your money — private, local, and built for clarity.</p>
        </div>
      </div>

      <section className="about-hero">
        <div className="about-hero-top">
          <div className="about-hero-brand">
            <div className="about-hero-mark" aria-hidden="true">
              <svg viewBox="0 0 40 40" fill="none">
                <path d="M11 28v-7m8 7V17m8 11V11" stroke="#17334A" strokeWidth="2.8" strokeLinecap="round" />
                <path d="m10 17 7-5 6 2 8-7m0 0h-5m5 0v5" stroke="#137A5B" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <span className="about-hero-eyebrow">PERSONAL FINANCE WORKSPACE</span>
              <h2>A clearer view of your money.</h2>
            </div>
          </div>

          <div className="about-hero-actions">
            <button type="button" className="button about-hero-primary" onClick={onExportBackup}>
              <Download size={15} />
              <span>Export backup</span>
            </button>
            <button type="button" className="button about-hero-secondary" onClick={() => onNavigate("Contact")}>
              <Mail size={15} />
              <span>Contact</span>
            </button>
          </div>
        </div>

        <p className="about-hero-copy">
          Finora brings together multiple accounts, everyday spending, monthly budgets, savings goals,
          and recurring bills in one calm workspace—with no ads, no bank logins, and full ownership of your data.
        </p>

        <div className="about-pill-row" aria-label="Workspace highlights">
          <span className="about-pill"><HardDrive size={12} /> Local-first</span>
          <span className="about-pill"><ShieldCheck size={12} /> No bank login</span>
          <span className="about-pill"><Lock size={12} /> Encrypted backups</span>
          <span className="about-pill"><WifiOff size={12} /> Works offline</span>
        </div>

        <div className="about-snapshot" aria-label="Your current workspace snapshot">
          {stats.map((stat) => (
            <button
              type="button"
              key={stat.label}
              className="about-snapshot-item"
              onClick={() => onNavigate(stat.target)}
            >
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="about-section">
        <div className="about-section-head">
          <h2>How to use Finora</h2>
          <p>Jump straight into any section to manage your workspace.</p>
        </div>

        <div className="about-features-grid">
          {GUIDES.map(({ title, tag, description, icon: Icon, tone, section, action }) => (
            <article className="panel about-feature-card" key={title}>
              <div className="about-feature-top">
                <div className={`about-feature-icon tone-${tone}`}>
                  <Icon size={18} />
                </div>
                <span className="about-feature-tag">{tag}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <button type="button" className="plain-link about-feature-link" onClick={() => onNavigate(section)}>
                {action} <ArrowUpRight size={14} />
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="panel about-security-panel">
        <div className="about-security-head">
          <div className="about-security-badge"><ShieldCheck size={18} /></div>
          <div>
            <h2>Privacy & local security</h2>
            <p>Finora is designed so your financial records stay strictly under your control.</p>
          </div>
        </div>

        <div className="about-security-grid">
          {SECURITY_PILLARS.map(({ title, description, icon: Icon }) => (
            <div className="about-security-card" key={title}>
              <div className="about-security-card-icon"><Icon size={16} /></div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          ))}
        </div>

        <div className="about-security-footer">
          <p>Use Settings to customize theme, alert thresholds, PIN recovery, or manage backups.</p>
          <div className="about-security-actions">
            <button type="button" className="button button-outline" onClick={onOpenSettings}>
              <Settings size={14} />
              <span>Open Settings</span>
            </button>
            <button type="button" className="button button-primary" onClick={onExportBackup}>
              <Download size={14} />
              <span>Create backup</span>
            </button>
          </div>
        </div>
      </section>

      <section className="panel about-faq-panel">
        <div className="about-section-head">
          <h2>Frequently asked questions</h2>
          <p>Quick answers about local storage, transfers, PIN recovery, and backups.</p>
        </div>

        <div className="about-faq-list">
          {FAQS.map((item, index) => {
            const expanded = openFaq === index;
            const panelId = `about-faq-answer-${index}`;
            return (
              <div className={`about-faq-item${expanded ? " is-open" : ""}`} key={item.question}>
                <button
                  type="button"
                  className="about-faq-trigger"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpenFaq(expanded ? null : index)}
                >
                  <span>{item.question}</span>
                  <ChevronDown size={16} className="about-faq-chevron" />
                </button>
                {expanded && <p id={panelId} className="about-faq-answer">{item.answer}</p>}
              </div>
            );
          })}
        </div>
      </section>

      <footer className="panel about-footer">
        <div className="about-footer-meta">
          <strong>Finora Personal Finance</strong>
          <span>v1.0 &middot; Local workspace &middot; Installable on mobile & desktop</span>
        </div>
        <div className="about-footer-links">
          <button type="button" className="plain-link" onClick={onExportBackup}>Backup & restore</button>
          <button type="button" className="plain-link" onClick={onOpenSettings}>Settings</button>
          <button type="button" className="plain-link" onClick={() => onNavigate("Contact")}>Contact</button>
        </div>
      </footer>
    </div>
  );
}
