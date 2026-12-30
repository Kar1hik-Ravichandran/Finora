import { useMemo, useState } from "react";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, ChevronLeft, CreditCard, Download,
  FileText, Landmark, Pencil, Plus, Printer, Search, ShieldCheck, Smartphone, Star, Trash2, Wallet, X,
} from "lucide-react";
import {
  ACCOUNT_TYPE_LABELS, buildAccountStatementCsv, buildStatementHtml, downloadCsvFile, findAccountLabel,
  formatMaskedAccount, getAccountStatementRows, getAccountSummary, getAccountTheme, getTotalAccountTotals,
  getTransactionReference, printHtmlDocument,
} from "../accounts";
import { formatDate, formatMoney } from "../data";
import type { Account, AccountType, Transaction } from "../types";

export function AccountTypeIcon({ type, size = 18 }: { type: AccountType; size?: number }) {
  if (type === "credit") return <CreditCard size={size} />;
  if (type === "cash") return <Banknote size={size} />;
  if (type === "wallet") return <Smartphone size={size} />;
  return <Landmark size={size} />;
}

export function AccountsOverview({
  accounts, transactions, onAddAccount, onOpenAccount, onEditAccount, onAddTransaction, onTransfer,
}: {
  accounts: Account[];
  transactions: Transaction[];
  onAddAccount: () => void;
  onOpenAccount: (accountId: string) => void;
  onEditAccount: (account: Account) => void;
  onAddTransaction: (type: "income" | "expense", accountId?: string) => void;
  onTransfer: (fromAccountId?: string) => void;
}) {
  const totals = useMemo(() => getTotalAccountTotals(accounts, transactions), [accounts, transactions]);
  const unassignedCount = useMemo(
    () => transactions.filter((item) => !item.accountId || !accounts.some((acc) => acc.id === item.accountId)).length,
    [transactions, accounts],
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BANKING &amp; BALANCES</div>
          <h1>Accounts</h1>
          <p>Manage multiple accounts, track live balances, and view statements.</p>
        </div>
        <div className="heading-actions">
          {accounts.length >= 2 && (
            <button type="button" className="button button-outline" onClick={() => onTransfer()}>
              <ArrowLeftRight size={15} /> Transfer
            </button>
          )}
          <button type="button" className="button button-primary" onClick={onAddAccount}>
            <Plus size={16} /> Add account
          </button>
        </div>
      </div>

      <div className="accounts-summary-grid">
        <div className="summary-card balance-card">
          <div className="card-label">Net available balance <span className="label-icon"><Wallet size={16} /></span></div>
          <div className="metric-value">{formatMoney(totals.netBalance)}</div>
          <div className="metric-foot"><span>Total cash &amp; bank minus credit due</span></div>
        </div>
        <div className="summary-card">
          <div className="card-label">Bank &amp; cash balance <span className="label-icon green"><Landmark size={16} /></span></div>
          <div className="metric-value">{formatMoney(totals.totalAssets)}</div>
          <div className="metric-foot"><span>{accounts.filter((a) => a.type !== "credit").length} deposit / wallet account{accounts.filter((a) => a.type !== "credit").length === 1 ? "" : "s"}</span></div>
        </div>
        <div className="summary-card">
          <div className="card-label">Credit card due <span className="label-icon orange"><CreditCard size={16} /></span></div>
          <div className="metric-value">{formatMoney(totals.totalCreditDue)}</div>
          <div className="metric-foot"><span>{accounts.filter((a) => a.type === "credit").length} credit card{accounts.filter((a) => a.type === "credit").length === 1 ? "" : "s"}</span></div>
        </div>
      </div>

      {accounts.length ? (
        <div className="bank-cards-grid">
          {accounts.map((account) => {
            const theme = getAccountTheme(account.color);
            const summary = getAccountSummary(account, transactions);
            const isCredit = account.type === "credit";
            const creditUsedPct = isCredit && account.creditLimit
              ? Math.min(100, Math.round((Math.max(0, summary.balance) / account.creditLimit) * 100))
              : 0;
            return (
              <article className="bank-card-shell panel" key={account.id}>
                <button
                  type="button"
                  className="bank-card-face"
                  style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}
                  onClick={() => onOpenAccount(account.id)}
                  aria-label={`Open ${account.name}, balance ${formatMoney(summary.balance)}`}
                >
                  <div className="bank-card-top">
                    <div className="bank-card-identity">
                      <span className="bank-card-icon" style={{ color: theme.accent }}>
                        <AccountTypeIcon type={account.type} size={18} />
                      </span>
                      <div>
                        <strong>{account.bankName || ACCOUNT_TYPE_LABELS[account.type]}</strong>
                        <span>{ACCOUNT_TYPE_LABELS[account.type]}</span>
                      </div>
                    </div>
                    {account.isDefault && (
                      <span className="bank-card-default"><Star size={11} fill="currentColor" /> Default</span>
                    )}
                  </div>
                  <div className="bank-card-balance">
                    <span>{isCredit ? "Outstanding due" : "Available balance"}</span>
                    <strong>{formatMoney(summary.balance)}</strong>
                  </div>
                  {isCredit && account.creditLimit && (
                    <div className="bank-card-limit">
                      <div className="bank-card-limit-track">
                        <span style={{ width: `${creditUsedPct}%`, background: creditUsedPct >= 85 ? "#f87171" : theme.accent }} />
                      </div>
                      <div>
                        <span>{creditUsedPct}% used</span>
                        <span>{formatMoney(summary.availableCredit ?? 0)} avail.</span>
                      </div>
                    </div>
                  )}
                  <div className="bank-card-bottom">
                    <span className="bank-card-name">{account.name}</span>
                    {account.lastFour && /^\d{4}$/.test(account.lastFour) && (
                      <span className="bank-card-number">{formatMaskedAccount(account)}</span>
                    )}
                  </div>
                </button>
                <div className="bank-card-actions">
                  <div className="bank-card-meta">
                    <span>{summary.transactionCount} transaction{summary.transactionCount === 1 ? "" : "s"}</span>
                  </div>
                  <div className="bank-card-buttons">
                    <button type="button" title={`Add transaction on ${account.name}`} onClick={() => onAddTransaction("expense", account.id)}>
                      <Plus size={14} /> Entry
                    </button>
                    <button type="button" title={`Edit ${account.name}`} aria-label={`Edit ${account.name}`} onClick={() => onEditAccount(account)}>
                      <Pencil size={13} />
                    </button>
                    <button type="button" className="bank-card-open-btn" onClick={() => onOpenAccount(account.id)}>
                      View <ArrowUpRight size={13} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="panel accounts-empty-panel">
          <div className="accounts-empty-icon"><Landmark size={24} /></div>
          <h2>Add your first account</h2>
          <p>Create savings, current, cash, wallet, or credit card accounts to track live balances and download receipts.</p>
          <button type="button" className="button button-primary" onClick={onAddAccount}>
            <Plus size={16} /> Add account
          </button>
        </div>
      )}

      {unassignedCount > 0 && accounts.length > 0 && (
        <div className="info-note">
          <Wallet size={17} />
          <span>
            <strong>{unassignedCount} transaction{unassignedCount === 1 ? " is" : "s are"} not linked to an account.</strong> Edit {unassignedCount === 1 ? "it" : "them"} from Transactions to include {unassignedCount === 1 ? "it" : "them"} in an account balance.
          </span>
        </div>
      )}

      <div className="info-note">
        <ShieldCheck size={17} />
        <span><strong>Local balance tracking only.</strong> Finora calculates account balances from your recorded entries in this browser; it does not connect to banks or move money.</span>
      </div>
    </>
  );
}

export function AccountDetail({
  account, accounts, transactions, onBack, onEditAccount, onDeleteAccount, onAddTransaction, onTransfer, onOpenReceipt, onNotify,
}: {
  account: Account;
  accounts: Account[];
  transactions: Transaction[];
  onBack: () => void;
  onEditAccount: (account: Account) => void;
  onDeleteAccount: (account: Account) => void;
  onAddTransaction: (type: "income" | "expense", accountId: string) => void;
  onTransfer: (fromAccountId: string) => void;
  onOpenReceipt: (transaction: Transaction) => void;
  onNotify: (message: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "credit" | "debit" | "transfer">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const theme = getAccountTheme(account.color);
  const summary = useMemo(() => getAccountSummary(account, transactions), [account, transactions]);
  const allRows = useMemo(() => getAccountStatementRows(account, transactions), [account, transactions]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter(({ transaction, direction }) => {
      if (kindFilter === "credit" && direction !== "credit") return false;
      if (kindFilter === "debit" && direction !== "debit") return false;
      if (kindFilter === "transfer" && transaction.type !== "transfer") return false;
      if (dateFrom && transaction.date < dateFrom) return false;
      if (dateTo && transaction.date > dateTo) return false;
      if (!q) return true;
      const ref = getTransactionReference(transaction);
      return `${transaction.name} ${transaction.category} ${transaction.method} ${transaction.upiApp ?? ""} ${transaction.note} ${ref} ${transaction.amount}`.toLowerCase().includes(q);
    });
  }, [allRows, kindFilter, dateFrom, dateTo, search]);

  const isCredit = account.type === "credit";
  const creditUsedPct = isCredit && account.creditLimit
    ? Math.min(100, Math.round((Math.max(0, summary.balance) / account.creditLimit) * 100))
    : 0;

  const handleDownloadStatementCsv = () => {
    const csv = buildAccountStatementCsv(account, filteredRows, accounts);
    const slug = account.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "account";
    downloadCsvFile(csv, `finora-statement-${slug}.csv`);
    onNotify("Account statement CSV downloaded");
  };

  const handlePrintStatement = () => {
    const hasFilter = filteredRows.length !== allRows.length;
    const printSummary = hasFilter
      ? {
          ...summary,
          totalCredits: filteredRows.reduce((sum, row) => sum + (row.direction === "credit" ? row.transaction.amount : 0), 0),
          totalDebits: filteredRows.reduce((sum, row) => sum + (row.direction === "debit" ? row.transaction.amount : 0), 0),
          transactionCount: filteredRows.length,
        }
      : summary;
    const filterParts: string[] = [];
    if (search.trim()) filterParts.push(`Search: "${search.trim()}"`);
    if (kindFilter !== "all") filterParts.push(`Type: ${kindFilter}`);
    if (dateFrom || dateTo) filterParts.push(`Dates: ${dateFrom || "start"} to ${dateTo || "today"}`);
    const filterNote = hasFilter && filterParts.length
      ? `Filtered statement (${filterParts.join(" · ")}). Totals reflect the ${filteredRows.length} shown row${filteredRows.length === 1 ? "" : "s"}; balance shows current account balance.`
      : undefined;
    const html = buildStatementHtml(account, filteredRows, accounts, printSummary, filterNote);
    const printed = printHtmlDocument(html);
    if (!printed) onNotify("Unable to open print preview in this browser");
  };

  return (
    <>
      <div className="account-detail-back">
        <button type="button" className="plain-link" onClick={onBack}>
          <ChevronLeft size={16} /> Back to Accounts
        </button>
      </div>

      <section
        className="account-hero-card"
        style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}
      >
        <div className="account-hero-main">
          <div className="account-hero-identity">
            <span className="bank-card-icon large" style={{ color: theme.accent }}>
              <AccountTypeIcon type={account.type} size={22} />
            </span>
            <div>
              <div className="account-hero-eyebrow">
                {account.bankName || ACCOUNT_TYPE_LABELS[account.type]} · {formatMaskedAccount(account)}
                {account.isDefault && <span className="bank-card-default"><Star size={11} fill="currentColor" /> Default</span>}
              </div>
              <h1>{account.name}</h1>
              <span className="account-hero-type">{ACCOUNT_TYPE_LABELS[account.type]}</span>
            </div>
          </div>
          <div className="account-hero-balance">
            <span>{isCredit ? "Outstanding balance" : "Available balance"}</span>
            <strong>{formatMoney(summary.balance)}</strong>
            {isCredit && account.creditLimit && (
              <small>Limit {formatMoney(account.creditLimit)} · {formatMoney(summary.availableCredit ?? 0)} available ({creditUsedPct}% used)</small>
            )}
          </div>
        </div>

        <div className="account-hero-stats">
          <div>
            <span>Opening balance</span>
            <strong>{formatMoney(account.openingBalance)}</strong>
          </div>
          <div>
            <span>Total credits</span>
            <strong className="hero-positive">+{formatMoney(summary.totalCredits)}</strong>
          </div>
          <div>
            <span>Total debits</span>
            <strong className="hero-debit">−{formatMoney(summary.totalDebits)}</strong>
          </div>
          <div>
            <span>Transactions</span>
            <strong>{summary.transactionCount}</strong>
          </div>
        </div>

        <div className="account-hero-actions">
          <div className={`account-hero-primary-actions ${accounts.length >= 2 ? "has-transfer" : ""}`}>
            <button type="button" className="hero-btn hero-btn-primary" onClick={() => onAddTransaction("expense", account.id)}>
              <ArrowUpRight size={15} /> <span>Debit</span>
            </button>
            <button type="button" className="hero-btn" onClick={() => onAddTransaction("income", account.id)}>
              <ArrowDownLeft size={15} /> <span>Credit</span>
            </button>
            {accounts.length >= 2 && (
              <button type="button" className="hero-btn" onClick={() => onTransfer(account.id)}>
                <ArrowLeftRight size={15} /> <span>Transfer</span>
              </button>
            )}
          </div>
          <div className="account-hero-secondary-actions">
            <button type="button" className="hero-btn" onClick={handleDownloadStatementCsv} aria-label="Download statement CSV">
              <Download size={14} /> <span>CSV</span>
            </button>
            <button type="button" className="hero-btn" onClick={handlePrintStatement} aria-label="Print or save PDF statement">
              <Printer size={14} /> <span>PDF</span>
            </button>
            <button type="button" className="hero-btn" onClick={() => onEditAccount(account)} aria-label="Edit account">
              <Pencil size={14} /> <span>Edit</span>
            </button>
            <button type="button" className="hero-btn hero-btn-danger" onClick={() => onDeleteAccount(account)} aria-label="Delete account">
              <Trash2 size={14} /> <span>Delete</span>
            </button>
          </div>
        </div>
      </section>

      <section className="panel account-passbook">
        <div className="panel-heading">
          <div>
            <h2>Account activity</h2>
            <p>Tap any transaction to view its full receipt and download details.</p>
          </div>
          <span className="result-count">{filteredRows.length} entries</span>
        </div>

        <div className="account-passbook-controls">
          <div className="search-box account-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search merchant, ref ID, note..."
              aria-label="Search account transactions"
            />
            {search && (
              <button type="button" className="search-clear" aria-label="Clear account search" onClick={() => setSearch("")}>
                <X size={13} />
              </button>
            )}
          </div>
          <div className="filter-chips">
            {([
              ["all", "All"],
              ["credit", "Credits"],
              ["debit", "Debits"],
              ["transfer", "Transfers"],
            ] as const).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={kindFilter === value ? "chip-active" : ""}
                aria-pressed={kindFilter === value}
                onClick={() => setKindFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="account-date-range">
            <input type="date" aria-label="From date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} />
            <span>to</span>
            <input type="date" aria-label="To date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} />
          </div>
        </div>

        {filteredRows.length ? (
          <div className="passbook-list">
            {filteredRows.map(({ transaction, direction, runningBalance }) => {
              const isTransfer = transaction.type === "transfer";
              const counterparty = isTransfer
                ? transaction.accountId === account.id
                  ? `To ${findAccountLabel(transaction.toAccountId, accounts)}`
                  : `From ${findAccountLabel(transaction.accountId, accounts)}`
                : `${transaction.category} · ${transaction.upiApp ? `${transaction.method} (${transaction.upiApp})` : transaction.method}`;
              return (
                <button
                  type="button"
                  key={transaction.id}
                  className="passbook-row"
                  onClick={() => onOpenReceipt(transaction)}
                >
                  <span className={`transaction-icon ${isTransfer ? "icon-3" : direction === "credit" ? "icon-1" : "icon-4"}`}>
                    {isTransfer ? <ArrowLeftRight size={16} /> : direction === "credit" ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                  </span>
                  <span className="passbook-details">
                    <strong>{transaction.name}</strong>
                    <span>{counterparty}</span>
                    <small>{formatDate(transaction.date)} · Ref: {getTransactionReference(transaction)}</small>
                  </span>
                  <span className="passbook-amounts">
                    <strong className={direction === "credit" ? "positive" : "debit"}>
                      {direction === "credit" ? "+" : "−"}{formatMoney(transaction.amount)}
                    </strong>
                    <small>Bal: {formatMoney(runningBalance)}</small>
                  </span>
                  <span className="passbook-receipt-hint" aria-hidden="true">
                    <FileText size={15} />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <div><FileText size={18} /></div>
            <span>No transactions match this view on {account.name}.</span>
          </div>
        )}
      </section>
    </>
  );
}
