import { useState } from "react";
import {
  AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, Ellipsis, Eye, EyeOff,
  HandCoins, House, Landmark, Plus, ShieldCheck, Target, TrendingDown, TrendingUp, Wallet, Zap,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMaskedAccount, getAccountSummary, getAccountTheme } from "../accounts";
import { currentMonthKey, formatDate, formatMoney, getBillOccurrences, getDaysOverdue, getDaysUntilDue, localDateKey } from "../data";
import type { FinanceData, Transaction } from "../types";

type Section = "Overview" | "Accounts" | "Account details" | "Transactions" | "Budgets" | "Goals" | "Completed goals" | "Bills & subscriptions" | "Bill history" | "Reports" | "About" | "Contact";
type Period = "Week" | "Month" | "Quarter" | "Year";

const colors = ["#7188ec", "#29b786", "#f3a64a", "#8c6ce3", "#e66d78", "#50a9bc", "#a9b879", "#b58b70"];

function maskValue(formatted: string, hidden: boolean) {
  return hidden ? "₹••••••" : formatted;
}

export function OverviewPage({
  data, profileName, income, expenses, balance, saved, budgetSpend, budgetTotal,
  categoryData, chartData, period, setPeriod, changeSection, addTransaction, onOpenAccount, onOpenReceipt, onAddAccount,
}: {
  profileName: string;
  data: FinanceData;
  income: number;
  expenses: number;
  balance: number;
  saved: number;
  budgetSpend: number;
  budgetTotal: number;
  categoryData: { name: string; value: number }[];
  chartData: { label: string; income: number; expenses: number }[];
  period: Period;
  setPeriod: (period: Period) => void;
  changeSection: (section: Section) => void;
  addTransaction: (type?: "income" | "expense" | "transfer", accountId?: string) => void;
  onOpenAccount: (accountId: string) => void;
  onOpenReceipt: (transaction: Transaction) => void;
  onAddAccount: () => void;
}) {
  const [hideBalances, setHideBalances] = useState(false);

  const accounts = data.accounts ?? [];
  const monthKey = currentMonthKey();
  const today = localDateKey();
  const monthExpenseCount = data.transactions.filter((item) => item.type === "expense" && item.date.startsWith(monthKey)).length;
  const netMonth = income - expenses;
  const savingsRate = income > 0 ? Math.round((netMonth / income) * 100) : null;

  const billOccurrences = data.bills.flatMap((bill) => getBillOccurrences(bill).map((occurrence) => ({ bill, occurrence })));
  const overdue = billOccurrences
    .filter(({ occurrence }) => !occurrence.paid && getDaysOverdue(occurrence.due, today) > 0)
    .sort((a, b) => a.occurrence.due.localeCompare(b.occurrence.due));
  const upcoming = billOccurrences
    .filter(({ occurrence }) => !occurrence.paid && getDaysOverdue(occurrence.due, today) === 0)
    .sort((a, b) => a.occurrence.due.localeCompare(b.occurrence.due))
    .slice(0, 3);
  const dueTodayCount = billOccurrences.filter(({ occurrence }) => !occurrence.paid && occurrence.due === today).length;

  const recent = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const activeGoals = data.goals.filter((goal) => goal.saved < goal.target);
  const goalPreview = (activeGoals.length ? activeGoals : data.goals).slice(0, 2);

  const percentage = budgetTotal ? Math.min(Math.round(budgetSpend / budgetTotal * 100), 100) : 0;
  const selectedNet = chartData.reduce((sum, item) => sum + item.income - item.expenses, 0);
  const todayLabel = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toUpperCase();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = profileName.trim().split(/\s+/)[0] || "there";

  const tooltipStyle = {
    background: "var(--surface)",
    border: "1px solid var(--line)",
    borderRadius: 10,
    color: "var(--text)",
    boxShadow: "0 10px 28px rgba(0,0,0,.22)",
  };

  return (
    <>
      <div className="page-heading overview-heading">
        <div>
          <div className="eyebrow">{todayLabel}</div>
          <h1>{greeting}, {firstName}</h1>
          <p>Here’s a clear snapshot of your finances today.</p>
        </div>
        <div className="overview-quick-actions">
          <button type="button" className="button button-primary" onClick={() => addTransaction("expense")}>
            <Plus size={15} /> Expense
          </button>
          <button type="button" className="button button-outline" onClick={() => addTransaction("income")}>
            <ArrowDownLeft size={15} /> Income
          </button>
          {accounts.length >= 2 && (
            <button type="button" className="button button-outline" onClick={() => addTransaction("transfer")}>
              <ArrowLeftRight size={15} /> Transfer
            </button>
          )}
        </div>
      </div>

      {(overdue.length > 0 || dueTodayCount > 0) && (
        <button
          type="button"
          className={`overview-alert-bar ${overdue.length > 0 ? "is-overdue" : "is-today"}`}
          onClick={() => changeSection("Bills & subscriptions")}
        >
          <AlertTriangle size={16} />
          <span>
            {overdue.length > 0
              ? <><strong>{overdue.length} overdue bill{overdue.length === 1 ? "" : "s"}</strong> waiting to be marked paid.</>
              : <><strong>{dueTodayCount} bill{dueTodayCount === 1 ? "" : "s"} due today.</strong> Review your upcoming payments.</>}
          </span>
          <span className="overview-alert-cta">View bills <ArrowUpRight size={13} /></span>
        </button>
      )}

      <div className="summary-grid overview-summary-grid">
        <div className="summary-card balance-card">
          <div className="card-label">
            <span>{accounts.length ? "Total net balance" : "Net recorded cash flow"}</span>
            <button
              type="button"
              className="balance-eye-btn"
              onClick={() => setHideBalances(!hideBalances)}
              aria-label={hideBalances ? "Show balances" : "Hide balances"}
              title={hideBalances ? "Show balances" : "Hide balances"}
            >
              {hideBalances ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <div className="metric-value tabular-nums">{maskValue(formatMoney(balance), hideBalances)}</div>
          <div className="metric-foot overview-balance-foot">
            <span>{accounts.length ? `Across ${accounts.length} account${accounts.length === 1 ? "" : "s"}` : "Income minus expenses"}</span>
            {savingsRate !== null && (
              <span className={`savings-rate-pill ${savingsRate >= 0 ? "pos" : "neg"}`}>
                {savingsRate >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                {savingsRate >= 0 ? `${savingsRate}% saved` : "Over income"}
              </span>
            )}
          </div>
        </div>

        <div className="summary-card">
          <div className="card-label">Income this month<span className="label-icon green"><ArrowDownLeft size={16} /></span></div>
          <div className="metric-value tabular-nums">{maskValue(formatMoney(income), hideBalances)}</div>
          <div className="metric-foot"><span>Across all sources</span></div>
        </div>

        <div className="summary-card">
          <div className="card-label">Expenses this month<span className="label-icon orange"><ArrowUpRight size={16} /></span></div>
          <div className="metric-value tabular-nums">{maskValue(formatMoney(expenses), hideBalances)}</div>
          <div className="metric-foot"><span>{monthExpenseCount} transaction{monthExpenseCount === 1 ? "" : "s"}</span></div>
        </div>

        <div className="summary-card">
          <div className="card-label">Total saved<span className="label-icon violet"><HandCoins size={16} /></span></div>
          <div className="metric-value tabular-nums">{maskValue(formatMoney(saved), hideBalances)}</div>
          <div className="metric-foot"><span>{data.goals.length} savings goal{data.goals.length === 1 ? "" : "s"}</span></div>
        </div>
      </div>

      <section className="panel overview-accounts-strip">
        <div className="panel-heading">
          <div>
            <h2>Your accounts</h2>
            <p>{accounts.length ? "Live balances updated with every transaction" : "Add bank, cash, or credit card accounts to track live balances"}</p>
          </div>
          <button type="button" className="plain-link" onClick={() => changeSection("Accounts")}>
            Manage accounts <ArrowUpRight size={14} />
          </button>
        </div>
        <div className="overview-accounts-list">
          {accounts.slice(0, 4).map((account) => {
            const theme = getAccountTheme(account.color);
            const accSummary = getAccountSummary(account, data.transactions);
            const isCredit = account.type === "credit";
            const limitPct = isCredit && account.creditLimit
              ? Math.min(100, Math.round((Math.max(0, accSummary.balance) / account.creditLimit) * 100))
              : null;
            return (
              <button
                type="button"
                key={account.id}
                className="overview-account-chip"
                onClick={() => onOpenAccount(account.id)}
              >
                <span className="overview-account-swatch" style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}>
                  <Landmark size={15} color={theme.accent} />
                </span>
                <span className="overview-account-info">
                  <strong>{account.name}</strong>
                  <small>{account.lastFour ? formatMaskedAccount(account) : (account.bankName || formatMaskedAccount(account))}</small>
                </span>
                <span className={`overview-account-balance tabular-nums ${isCredit && accSummary.balance > 0 ? "debit" : ""}`}>
                  {maskValue(formatMoney(accSummary.balance), hideBalances)}
                  {isCredit && <small>{limitPct !== null ? `${limitPct}% limit` : "due"}</small>}
                </span>
              </button>
            );
          })}
          {accounts.length < 4 && (
            <button type="button" className="overview-account-chip overview-account-add" onClick={onAddAccount}>
              <span className="overview-account-add-icon"><Plus size={16} /></span>
              <span className="overview-account-info">
                <strong>Add account</strong>
                <small>Bank, cash, or card</small>
              </span>
            </button>
          )}
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel trend-panel">
          <div className="panel-heading">
            <div><h2>Cash flow</h2><p>Income vs. expenses over time</p></div>
            <div className="segmented">
              {(["Week", "Month", "Quarter", "Year"] as Period[]).map((value) => (
                <button type="button" key={value} className={period === value ? "selected" : ""} onClick={() => setPeriod(value)}>{value}</button>
              ))}
            </div>
          </div>
          <div className="chart-key">
            <span><i className="key-dot income-dot" /> Income</span>
            <span><i className="key-dot expense-dot" /> Expenses</span>
          </div>
          <div className="cash-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2dbb86" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#2dbb86" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8797eb" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#8797eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} dy={9} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} tickFormatter={(value) => { const n = Number(value); return Math.abs(n) >= 100000 ? `${(n / 100000).toFixed(1)}L` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}k` : String(n); }} />
                <Tooltip formatter={(value) => formatMoney(Number(value))} contentStyle={tooltipStyle} labelStyle={{ color: "var(--text)", fontWeight: 600 }} itemStyle={{ color: "var(--text)" }} />
                <Area type="monotone" dataKey="income" name="Income" stroke="#29b786" strokeWidth={2.5} fill="url(#incomeFill)" activeDot={{ r: 4 }} />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#8898ed" strokeWidth={2.5} fill="url(#expenseFill)" activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-summary">
            <div>
              <span>Net cash flow · selected period</span>
              <strong className={`tabular-nums ${selectedNet >= 0 ? "text-green" : "text-red"}`}>{maskValue(formatMoney(selectedNet), hideBalances)}</strong>
            </div>
            <div className="chart-summary-note">
              <span className={`trend-badge ${selectedNet < 0 ? "is-neg" : ""}`}>{selectedNet >= 0 ? "Net positive" : "Net negative"}</span>
              <span>Excludes internal transfers</span>
            </div>
          </div>
        </section>

        <section className="panel budget-panel">
          <div className="panel-heading">
            <div><h2>Monthly budget</h2><p>Your spending plan at a glance</p></div>
            <button type="button" className="plain-link" onClick={() => changeSection("Budgets")}>View budgets <ArrowUpRight size={14} /></button>
          </div>
          {data.budgets.length ? (
            <>
              <div className="budget-total">
                <div><span>Spent so far</span><strong className="tabular-nums">{maskValue(formatMoney(budgetSpend), hideBalances)}</strong></div>
                <div className="budget-limit tabular-nums">of {maskValue(formatMoney(budgetTotal), hideBalances)}</div>
              </div>
              <div className="progress-track budget-progress">
                <span style={{ width: `${percentage}%`, background: percentage >= 100 ? "#e76d75" : percentage >= 85 ? "#f3a64a" : undefined }} />
              </div>
              <div className="budget-progress-label">
                <span>{percentage}% used</span>
                <strong className="tabular-nums">{maskValue(formatMoney(Math.max(0, budgetTotal - budgetSpend)), hideBalances)} left</strong>
              </div>
              <div className="budget-list">
                {data.budgets.slice(0, 4).map((budget, index) => {
                  const spent = data.transactions
                    .filter((item) => item.type === "expense" && item.category === budget.category && item.date.startsWith(monthKey))
                    .reduce((sum, item) => sum + item.amount, 0);
                  const width = Math.min(spent / budget.limit * 100, 100);
                  return (
                    <div className="budget-row" key={budget.category}>
                      <div className="budget-row-top">
                        <div><i className="category-dot" style={{ background: colors[index % colors.length] }} />{budget.category}</div>
                        <span className="tabular-nums">{maskValue(formatMoney(spent), hideBalances)} <em>/ {maskValue(formatMoney(budget.limit), hideBalances)}</em></span>
                      </div>
                      <div className="progress-track small-progress">
                        <span style={{ width: `${width}%`, background: width >= 90 ? "#e76d75" : colors[index % colors.length] }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="empty-state overview-empty">
              <div><Wallet size={18} /></div>
              <span>No monthly budgets yet.</span>
              <button type="button" className="plain-link" onClick={() => changeSection("Budgets")}>Set up budgets <ArrowUpRight size={13} /></button>
            </div>
          )}
        </section>

        <section className="panel spending-panel">
          <div className="panel-heading">
            <div><h2>Spending breakdown</h2><p>Where your money went this month</p></div>
            <button type="button" className="icon-btn small-icon-btn" onClick={() => changeSection("Reports")} aria-label="View spending report"><Ellipsis size={18} /></button>
          </div>
          {categoryData.length ? (
            <div className="spending-content">
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius="74%" outerRadius="92%" paddingAngle={3} stroke="none">
                      {categoryData.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} />)}
                    </Pie>
                    <Tooltip formatter={(value) => formatMoney(Number(value))} contentStyle={tooltipStyle} labelStyle={{ color: "var(--text)", fontWeight: 600 }} itemStyle={{ color: "var(--text)" }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <strong className="tabular-nums">{hideBalances ? "••••" : formatMoney(expenses, true)}</strong>
                  <span>Total spent</span>
                </div>
              </div>
              <div className="category-legend">
                {categoryData.slice(0, 5).map((item, index) => {
                  const share = expenses > 0 ? Math.round((item.value / expenses) * 100) : 0;
                  return (
                    <div key={item.name}>
                      <span><i className="category-dot" style={{ background: colors[index % colors.length] }} /><em className="legend-name">{item.name}</em></span>
                      <strong className="tabular-nums">{maskValue(formatMoney(item.value), hideBalances)} <small>{share}%</small></strong>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="empty-state overview-empty">
              <div><Wallet size={18} /></div>
              <span>Add expenses to see your spending breakdown.</span>
            </div>
          )}
        </section>

        <section className="panel recent-panel">
          <div className="panel-heading">
            <div><h2>Recent transactions</h2><p>Tap any item for receipt details</p></div>
            <button type="button" className="plain-link" onClick={() => changeSection("Transactions")}>See all <ArrowUpRight size={14} /></button>
          </div>
          <div className="transaction-list compact-list">
            {recent.length ? recent.map((item, index) => {
              const meta = [item.category, item.upiApp || undefined, formatDate(item.date)].filter(Boolean).join(" · ");
              return (
                <button type="button" className="transaction-row transaction-row-btn" key={item.id} onClick={() => onOpenReceipt(item)}>
                  <div className={`transaction-icon ${item.type === "transfer" ? "icon-3" : `icon-${index % 5}`}`}>
                    {item.type === "transfer" ? <ArrowLeftRight size={16} /> : item.type === "income" ? <ArrowDownLeft size={17} /> : item.category.includes("Food") ? <span>🍽</span> : item.category.includes("Rent") ? <House size={16} /> : item.category.includes("Transport") ? <span>↗</span> : <CreditCard size={16} />}
                  </div>
                  <div className="transaction-details">
                    <strong>{item.name}</strong>
                    <span>{meta}</span>
                  </div>
                  <strong className={`transaction-amount tabular-nums ${item.type === "income" ? "positive" : ""}`}>
                    {maskValue(`${item.type === "income" ? "+" : item.type === "transfer" ? "" : "−"}${formatMoney(item.amount)}`, hideBalances)}
                  </strong>
                </button>
              );
            }) : (
              <div className="empty-state overview-empty">
                <div><CreditCard size={18} /></div>
                <span>No transactions recorded yet.</span>
              </div>
            )}
          </div>
        </section>

        <section className="panel bills-panel">
          <div className="panel-heading">
            <div><h2>Upcoming bills</h2><p>Stay ahead of what’s due</p></div>
            <button type="button" className="plain-link" onClick={() => changeSection("Bills & subscriptions")}>View all <ArrowUpRight size={14} /></button>
          </div>
          {upcoming.length ? (
            <div className="upcoming-list">
              {upcoming.map(({ bill, occurrence }) => {
                const daysLeft = getDaysUntilDue(occurrence.due, today);
                const badge = daysLeft === 0 ? "Due today" : `In ${daysLeft}d`;
                return (
                  <div className="upcoming-row" key={`${bill.id}-${occurrence.due}`}>
                    <div className="bill-calendar">
                      <span>{new Date(`${occurrence.due}T00:00:00`).toLocaleDateString("en", { month: "short" })}</span>
                      <strong>{new Date(`${occurrence.due}T00:00:00`).getDate()}</strong>
                    </div>
                    <div className="upcoming-name">
                      <strong>{bill.name}</strong>
                      <span>{bill.frequency} · {bill.category}</span>
                    </div>
                    <div className="upcoming-amount">
                      <strong className="tabular-nums">{maskValue(formatMoney(bill.amount), hideBalances)}</strong>
                      <span className={`overview-bill-badge ${daysLeft === 0 ? "today" : ""}`}>{badge}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state overview-empty">
              <div><Wallet size={18} /></div>
              <span>No upcoming bills.</span>
            </div>
          )}
          {overdue.length > 0 && (
            <div className="overdue-bills-preview">
              <h3>Overdue ({overdue.length})</h3>
              <div className="upcoming-list">
                {overdue.slice(0, 3).map(({ bill, occurrence }) => {
                  const daysLate = getDaysOverdue(occurrence.due, today);
                  return (
                    <div className="upcoming-row overdue-preview-row" key={`${bill.id}-${occurrence.due}`}>
                      <div className="bill-calendar">
                        <span>{new Date(`${occurrence.due}T00:00:00`).toLocaleDateString("en", { month: "short" })}</span>
                        <strong>{new Date(`${occurrence.due}T00:00:00`).getDate()}</strong>
                      </div>
                      <div className="upcoming-name">
                        <strong>{bill.name}</strong>
                        <span>{bill.frequency} · {bill.category}</span>
                      </div>
                      <div className="upcoming-amount">
                        <strong className="tabular-nums">{maskValue(formatMoney(bill.amount), hideBalances)}</strong>
                        <span className="overview-bill-badge overdue">{daysLate}d late</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="panel goal-panel">
          <div className="panel-heading">
            <div><h2>Savings goals</h2><p>{activeGoals.length ? `${activeGoals.length} active goal${activeGoals.length === 1 ? "" : "s"} in progress` : "Track what you’re saving toward"}</p></div>
            <button type="button" className="plain-link" onClick={() => changeSection("Goals")}>View goals <ArrowUpRight size={14} /></button>
          </div>
          {goalPreview.length ? (
            <div className="goals-preview">
              {goalPreview.map((goal, index) => {
                const pct = Math.min(Math.round(goal.saved / goal.target * 100), 100);
                return (
                  <div className="goal-preview" key={goal.id}>
                    <div className={`goal-icon ${index ? "goal-icon-1" : "goal-icon-0"}`}>
                      {index ? <Zap size={17} /> : <ShieldCheck size={17} />}
                    </div>
                    <div className="goal-preview-body">
                      <div className="goal-preview-top">
                        <strong>{goal.name}</strong>
                        <span className="tabular-nums">{pct}%</span>
                      </div>
                      <div className="progress-track small-progress">
                        <span style={{ width: `${pct}%`, background: index ? "#e9ab5d" : "#29b786" }} />
                      </div>
                      <div className="goal-preview-bottom">
                        <span className="tabular-nums">{maskValue(formatMoney(goal.saved), hideBalances)} saved</span>
                        <span className="tabular-nums">of {maskValue(formatMoney(goal.target), hideBalances)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state overview-empty">
              <div><Target size={18} /></div>
              <span>No savings goals yet.</span>
              <button type="button" className="plain-link" onClick={() => changeSection("Goals")}>Create a goal <ArrowUpRight size={13} /></button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
