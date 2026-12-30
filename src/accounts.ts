import type { Account, AccountType, Transaction } from "./types";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  savings: "Savings account",
  current: "Current account",
  cash: "Cash wallet",
  credit: "Credit card",
  wallet: "Digital wallet",
};

export const ACCOUNT_THEMES: { id: string; label: string; from: string; to: string; accent: string }[] = [
  { id: "navy", label: "Midnight navy", from: "#14223d", to: "#243b66", accent: "#8de2bd" },
  { id: "emerald", label: "Emerald", from: "#0f4c3a", to: "#1f7a5c", accent: "#a8f0d1" },
  { id: "indigo", label: "Royal indigo", from: "#262f68", to: "#4759a8", accent: "#c7d1ff" },
  { id: "slate", label: "Charcoal slate", from: "#1f2937", to: "#3a4659", accent: "#cbd5e1" },
  { id: "plum", label: "Deep plum", from: "#3e224f", to: "#6c3c7e", accent: "#f2c6de" },
  { id: "amber", label: "Warm bronze", from: "#5b3719", to: "#925c28", accent: "#fde2b8" },
];

export function getAccountTheme(colorId?: string) {
  return ACCOUNT_THEMES.find((theme) => theme.id === colorId) ?? ACCOUNT_THEMES[0];
}

export function formatMaskedAccount(account: Pick<Account, "lastFour" | "type">) {
  if (account.lastFour && /^\d{4}$/.test(account.lastFour)) return `•••• ${account.lastFour}`;
  return ACCOUNT_TYPE_LABELS[account.type];
}

export function getDefaultAccountId(accounts: Account[]): string | undefined {
  return accounts.find((account) => account.isDefault)?.id ?? accounts[0]?.id;
}

export function generateReferenceId(date: string) {
  const datePart = date.replace(/-/g, "");
  const rand = typeof crypto !== "undefined" && crypto.getRandomValues
    ? Array.from(crypto.getRandomValues(new Uint8Array(3)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase()
    : Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0").toUpperCase();
  return `FIN-${datePart}-${rand}`;
}

export function getTransactionReference(transaction: Transaction) {
  if (transaction.referenceId?.trim()) return transaction.referenceId.trim();
  const datePart = transaction.date.replace(/-/g, "");
  const compactId = transaction.id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase() || "RECORD";
  return `FIN-${datePart}-${compactId}`;
}

/**
 * Signed balance impact of a single transaction on a specific account.
 * For credit cards, positive balance means outstanding amount owed (expenses increase it, payments/income decrease it).
 * For deposit/cash/wallet accounts, positive balance means available money (income increases it, expenses decrease it).
 */
export function getTransactionDeltaForAccount(account: Pick<Account, "id" | "type">, transaction: Transaction): number {
  const isCredit = account.type === "credit";
  let netFlow = 0;

  if (transaction.type === "income" && transaction.accountId === account.id) {
    netFlow += transaction.amount;
  } else if (transaction.type === "expense" && transaction.accountId === account.id) {
    netFlow -= transaction.amount;
  } else if (transaction.type === "transfer") {
    if (transaction.accountId === account.id) netFlow -= transaction.amount;
    if (transaction.toAccountId === account.id) netFlow += transaction.amount;
  }

  return isCredit ? -netFlow : netFlow;
}

export function isTransactionOnAccount(accountId: string, transaction: Transaction) {
  return transaction.accountId === accountId || (transaction.type === "transfer" && transaction.toAccountId === accountId);
}

export type AccountSummary = {
  balance: number;
  availableCredit?: number;
  totalCredits: number;
  totalDebits: number;
  transactionCount: number;
};

export function getAccountSummary(account: Account, transactions: Transaction[]): AccountSummary {
  let balance = account.openingBalance;
  let totalCredits = 0;
  let totalDebits = 0;
  let transactionCount = 0;

  for (const transaction of transactions) {
    if (!isTransactionOnAccount(account.id, transaction)) continue;
    transactionCount += 1;
    const isIncoming = (transaction.type === "income" && transaction.accountId === account.id)
      || (transaction.type === "transfer" && transaction.toAccountId === account.id);
    const isOutgoing = (transaction.type === "expense" && transaction.accountId === account.id)
      || (transaction.type === "transfer" && transaction.accountId === account.id);

    if (isIncoming) totalCredits += transaction.amount;
    if (isOutgoing) totalDebits += transaction.amount;
    balance += getTransactionDeltaForAccount(account, transaction);
  }

  const availableCredit = account.type === "credit" && account.creditLimit
    ? Math.max(0, account.creditLimit - Math.max(0, balance))
    : undefined;

  return { balance, availableCredit, totalCredits, totalDebits, transactionCount };
}

export function getTotalAccountTotals(accounts: Account[], transactions: Transaction[]) {
  let totalAssets = 0;
  let totalCreditDue = 0;
  for (const account of accounts) {
    const { balance } = getAccountSummary(account, transactions);
    if (account.type === "credit") {
      totalCreditDue += Math.max(0, balance);
    } else {
      totalAssets += balance;
    }
  }
  return {
    totalAssets,
    totalCreditDue,
    netBalance: totalAssets - totalCreditDue,
  };
}

export type AccountStatementRow = {
  transaction: Transaction;
  direction: "credit" | "debit";
  signedAmount: number;
  runningBalance: number;
};

/**
 * Returns transactions for a single account sorted newest-first, each paired
 * with the account's running balance immediately after that transaction.
 */
export function getAccountStatementRows(account: Account, transactions: Transaction[]): AccountStatementRow[] {
  const indexed = transactions
    .map((transaction, index) => ({ transaction, index }))
    .filter(({ transaction }) => isTransactionOnAccount(account.id, transaction))
    .sort((first, second) => {
      const dateCmp = first.transaction.date.localeCompare(second.transaction.date);
      if (dateCmp !== 0) return dateCmp;
      // Preserve array order safely: newer items sit earlier in app state, so reverse index chronologically.
      return second.index - first.index;
    });

  let runningBalance = account.openingBalance;
  const rows: AccountStatementRow[] = [];

  for (const { transaction } of indexed) {
    const delta = getTransactionDeltaForAccount(account, transaction);
    runningBalance += delta;
    const isIncoming = (transaction.type === "income" && transaction.accountId === account.id)
      || (transaction.type === "transfer" && transaction.toAccountId === account.id);
    rows.push({
      transaction,
      direction: isIncoming ? "credit" : "debit",
      signedAmount: isIncoming ? transaction.amount : -transaction.amount,
      runningBalance,
    });
  }

  return rows.reverse();
}

export function findAccountLabel(accountId: string | undefined, accounts: Account[]) {
  if (!accountId) return "Unassigned";
  const account = accounts.find((item) => item.id === accountId);
  if (!account) return "Removed account";
  return account.lastFour ? `${account.name} (•••• ${account.lastFour})` : account.name;
}

function csvSafeField(field: string) {
  const normalized = /^\s*[=+\-@\t\r\n]/.test(field) ? `'${field}` : field;
  return `"${normalized.replace(/"/g, '""')}"`;
}

function formatInrPlain(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDatePlain(value: string) {
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(parsed);
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildTransactionsCsv(transactions: Transaction[], accounts: Account[]) {
  const rows = [
    ["Date", "Reference ID", "Name", "Type", "Category", "Account", "To account", "Amount (INR)", "Payment method", "UPI app", "Notes"],
    ...transactions.map((item) => [
      item.date,
      getTransactionReference(item),
      item.name,
      item.type,
      item.category,
      findAccountLabel(item.accountId, accounts),
      item.type === "transfer" ? findAccountLabel(item.toAccountId, accounts) : "",
      String(item.amount),
      item.method,
      item.upiApp ?? "",
      item.note,
    ]),
  ];
  return rows.map((row) => row.map(csvSafeField).join(",")).join("\r\n");
}

export function buildAccountStatementCsv(account: Account, statementRows: AccountStatementRow[], accounts: Account[]) {
  const rows = [
    ["Account", account.name, "Bank", account.bankName || "-", "Type", ACCOUNT_TYPE_LABELS[account.type], "Number", formatMaskedAccount(account)],
    ["Opening balance (INR)", String(account.openingBalance)],
    [],
    ["Date", "Reference ID", "Description", "Type", "Category", "Counterparty / Account", "Method", "Debit (INR)", "Credit (INR)", "Balance (INR)", "Notes"],
    ...statementRows.map(({ transaction, direction, runningBalance }) => [
      transaction.date,
      getTransactionReference(transaction),
      transaction.name,
      transaction.type,
      transaction.category,
      transaction.type === "transfer"
        ? (transaction.accountId === account.id ? `To ${findAccountLabel(transaction.toAccountId, accounts)}` : `From ${findAccountLabel(transaction.accountId, accounts)}`)
        : "-",
      transaction.upiApp ? `${transaction.method} (${transaction.upiApp})` : transaction.method,
      direction === "debit" ? String(transaction.amount) : "",
      direction === "credit" ? String(transaction.amount) : "",
      String(runningBalance.toFixed(2)),
      transaction.note,
    ]),
  ];
  return rows.map((row) => row.map(csvSafeField).join(",")).join("\r\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsvFile(csv: string, filename: string) {
  downloadBlob(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), filename);
}

export function printHtmlDocument(html: string) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => window.setTimeout(() => iframe.remove(), 1500);
  iframe.contentWindow.onafterprint = cleanup;
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 150);
  return true;
}

export function buildReceiptHtml(transaction: Transaction, accounts: Account[]) {
  const reference = getTransactionReference(transaction);
  const typeLabel = transaction.type === "income" ? "Amount received" : transaction.type === "transfer" ? "Account transfer" : "Amount paid";
  const sign = transaction.type === "income" ? "+" : transaction.type === "transfer" ? "" : "−";
  const amountColor = transaction.type === "income" ? "#137a5b" : transaction.type === "transfer" ? "#243b66" : "#152341";
  const accountLabel = findAccountLabel(transaction.accountId, accounts);
  const toAccountLabel = transaction.type === "transfer" ? findAccountLabel(transaction.toAccountId, accounts) : "";

  const detailRows: [string, string][] = [
    ["Status", "Completed (local record)"],
    ["Reference ID", reference],
    ["Date", formatDatePlain(transaction.date)],
    [transaction.type === "transfer" ? "From account" : "Account", accountLabel],
    ...(toAccountLabel ? [["To account", toAccountLabel] as [string, string]] : []),
    ["Category", transaction.category],
    ["Payment method", transaction.method],
    ...(transaction.upiApp ? [["UPI app", transaction.upiApp] as [string, string]] : []),
    ...(transaction.note ? [["Notes", transaction.note] as [string, string]] : []),
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Finora Receipt - ${escapeHtml(reference)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 36px 20px; font-family: "Segoe UI", Arial, sans-serif; color: #152341; background: #f4f6fa; }
    .card { max-width: 520px; margin: 0 auto; background: #fff; border: 1px solid #e5e9f0; border-radius: 14px; overflow: hidden; }
    .head { padding: 24px 28px; background: #14223d; color: #fff; display: flex; justify-content: space-between; align-items: center; }
    .brand { font-size: 20px; font-weight: 700; letter-spacing: -0.5px; }
    .brand span { color: #8de2bd; }
    .tag { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #b7c6de; }
    .hero { padding: 26px 28px 20px; text-align: center; border-bottom: 1px dashed #d7dde8; }
    .label { font-size: 12px; color: #6b7689; margin-bottom: 6px; }
    .amount { font-size: 32px; font-weight: 700; color: ${amountColor}; letter-spacing: -0.8px; }
    .name { margin-top: 8px; font-size: 15px; font-weight: 600; color: #20283a; }
    table { width: 100%; border-collapse: collapse; padding: 12px 28px; }
    tr td { padding: 12px 28px; border-bottom: 1px solid #f0f2f7; font-size: 13px; }
    tr:last-child td { border-bottom: 0; }
    td:first-child { color: #7a8599; width: 42%; }
    td:last-child { text-align: right; font-weight: 600; color: #20283a; word-break: break-word; }
    .foot { padding: 16px 28px; background: #f9fafc; border-top: 1px solid #edf0f5; font-size: 11px; color: #7a8599; text-align: center; line-height: 1.5; }
    @media print { body { padding: 0; background: #fff; } .card { border: 0; max-width: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="brand">Finora<span>.</span></div>
      <div class="tag">Transaction Receipt</div>
    </div>
    <div class="hero">
      <div class="label">${escapeHtml(typeLabel)}</div>
      <div class="amount">${escapeHtml(`${sign}${formatInrPlain(transaction.amount)}`)}</div>
      <div class="name">${escapeHtml(transaction.name)}</div>
    </div>
    <table>
      ${detailRows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}
    </table>
    <div class="foot">This receipt was generated from your local Finora workspace. Finora does not process payments or connect to banks.</div>
  </div>
</body>
</html>`;
}

export function buildStatementHtml(
  account: Account,
  statementRows: AccountStatementRow[],
  accounts: Account[],
  summary: AccountSummary,
  filterNote?: string,
) {
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Finora Statement - ${escapeHtml(account.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px; font-family: "Segoe UI", Arial, sans-serif; color: #152341; background: #fff; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #14223d; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 700; }
    .brand span { color: #137a5b; }
    .meta { text-align: right; font-size: 12px; color: #5b667a; line-height: 1.5; }
    .filter-note { margin: -8px 0 14px; padding: 8px 12px; border-radius: 6px; background: #f4f6fa; color: #414b5f; font-size: 11px; }
    .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .box { padding: 12px; border: 1px solid #e3e8f0; border-radius: 8px; }
    .box small { display: block; font-size: 10px; color: #7a8599; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 4px; }
    .box strong { font-size: 15px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { text-align: left; padding: 9px 8px; border-bottom: 1px solid #cfd6e2; color: #5b667a; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
    td { padding: 9px 8px; border-bottom: 1px solid #edf0f5; vertical-align: top; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .credit { color: #137a5b; font-weight: 600; }
    .debit { color: #b7424e; font-weight: 600; }
    .foot { margin-top: 24px; font-size: 10.5px; color: #7a8599; text-align: center; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">Finora<span>.</span></div>
      <div style="font-size:13px;font-weight:600;margin-top:6px;">${escapeHtml(account.name)}</div>
      <div style="font-size:11.5px;color:#5b667a;">${escapeHtml(account.bankName || ACCOUNT_TYPE_LABELS[account.type])} · ${escapeHtml(formatMaskedAccount(account))}</div>
    </div>
    <div class="meta">
      <strong>Account Statement</strong><br />
      Generated ${escapeHtml(formatDatePlain(todayLocal))}<br />
      ${statementRows.length} transaction${statementRows.length === 1 ? "" : "s"}
    </div>
  </div>
  ${filterNote ? `<div class="filter-note">${escapeHtml(filterNote)}</div>` : ""}
  <div class="summary">
    <div class="box"><small>Opening balance</small><strong>${escapeHtml(formatInrPlain(account.openingBalance))}</strong></div>
    <div class="box"><small>Total credits</small><strong class="credit">${escapeHtml(formatInrPlain(summary.totalCredits))}</strong></div>
    <div class="box"><small>Total debits</small><strong class="debit">${escapeHtml(formatInrPlain(summary.totalDebits))}</strong></div>
    <div class="box"><small>${account.type === "credit" ? "Outstanding due" : "Current balance"}</small><strong>${escapeHtml(formatInrPlain(summary.balance))}</strong></div>
  </div>
  <table>
    <thead>
      <tr><th>Date</th><th>Description &amp; Ref</th><th>Category</th><th class="num">Debit</th><th class="num">Credit</th><th class="num">Balance</th></tr>
    </thead>
    <tbody>
      ${statementRows.length ? statementRows.map(({ transaction, direction, runningBalance }) => `
        <tr>
          <td style="white-space:nowrap;">${escapeHtml(formatDatePlain(transaction.date))}</td>
          <td><strong>${escapeHtml(transaction.name)}</strong><br /><span style="color:#7a8599;font-size:10px;">${escapeHtml(getTransactionReference(transaction))}${transaction.type === "transfer" ? ` · ${escapeHtml(transaction.accountId === account.id ? `To ${findAccountLabel(transaction.toAccountId, accounts)}` : `From ${findAccountLabel(transaction.accountId, accounts)}`)}` : ""}</span></td>
          <td>${escapeHtml(transaction.category)}</td>
          <td class="num debit">${direction === "debit" ? escapeHtml(formatInrPlain(transaction.amount)) : "—"}</td>
          <td class="num credit">${direction === "credit" ? escapeHtml(formatInrPlain(transaction.amount)) : "—"}</td>
          <td class="num"><strong>${escapeHtml(formatInrPlain(runningBalance))}</strong></td>
        </tr>`).join("") : `<tr><td colspan="6" style="text-align:center;color:#7a8599;padding:24px;">No transactions recorded on this account yet.</td></tr>`}
    </tbody>
  </table>
  <div class="foot">Generated from your local Finora browser workspace. Not an official bank statement.</div>
</body>
</html>`;
}

export async function renderReceiptPng(transaction: Transaction, accounts: Account[]): Promise<Blob> {
  const reference = getTransactionReference(transaction);
  const typeLabel = transaction.type === "income" ? "Amount received" : transaction.type === "transfer" ? "Account transfer" : "Amount paid";
  const sign = transaction.type === "income" ? "+" : transaction.type === "transfer" ? "" : "−";
  const amountColor = transaction.type === "income" ? "#137a5b" : transaction.type === "transfer" ? "#243b66" : "#152341";

  const detailRows: [string, string][] = [
    ["Status", "Completed (local record)"],
    ["Reference ID", reference],
    ["Date", formatDatePlain(transaction.date)],
    [transaction.type === "transfer" ? "From account" : "Account", findAccountLabel(transaction.accountId, accounts)],
    ...(transaction.type === "transfer" ? [["To account", findAccountLabel(transaction.toAccountId, accounts)] as [string, string]] : []),
    ["Category", transaction.category],
    ["Payment method", transaction.method],
    ...(transaction.upiApp ? [["UPI app", transaction.upiApp] as [string, string]] : []),
    ...(transaction.note ? [["Notes", transaction.note.slice(0, 48)] as [string, string]] : []),
  ];

  const width = 760;
  const height = 390 + detailRows.length * 52;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas rendering is unavailable in this browser.");
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = "#f4f6fa";
  ctx.fillRect(0, 0, width, height);

  const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number | number[]) => {
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const radii = Array.isArray(r) ? r : [r, r, r, r];
    const [tl = 0, tr = tl, br = tl, bl = tr] = radii;
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
  };
  const truncateText = (text: string, maxChars: number) =>
    text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;

  // Card
  const cardX = 32;
  const cardY = 28;
  const cardW = width - 64;
  const cardH = height - 56;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  drawRoundedRect(cardX, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.strokeStyle = "#e3e8f0";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Header band
  ctx.save();
  ctx.beginPath();
  drawRoundedRect(cardX, cardY, cardW, 84, [20, 20, 0, 0]);
  ctx.clip();
  ctx.fillStyle = "#14223d";
  ctx.fillRect(cardX, cardY, cardW, 84);
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 28px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Finora", cardX + 36, cardY + 52);
  const finoraWidth = ctx.measureText("Finora").width;
  ctx.fillStyle = "#8de2bd";
  ctx.fillText(".", cardX + 36 + finoraWidth, cardY + 52);

  ctx.fillStyle = "#b7c6de";
  ctx.font = "600 13px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("TRANSACTION RECEIPT", cardX + cardW - 36, cardY + 48);

  // Hero amount
  ctx.textAlign = "center";
  ctx.fillStyle = "#7a8599";
  ctx.font = "500 15px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(typeLabel, width / 2, cardY + 132);

  ctx.fillStyle = amountColor;
  ctx.font = "700 46px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(`${sign}${formatInrPlain(transaction.amount)}`, width / 2, cardY + 186);

  ctx.fillStyle = "#20283a";
  ctx.font = "600 19px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(truncateText(transaction.name, 44), width / 2, cardY + 224);

  // Dashed divider
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = "#d5dce6";
  ctx.beginPath();
  ctx.moveTo(cardX + 36, cardY + 254);
  ctx.lineTo(cardX + cardW - 36, cardY + 254);
  ctx.stroke();
  ctx.restore();

  // Detail rows
  let rowY = cardY + 296;
  for (const [label, value] of detailRows) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#7a8599";
    ctx.font = "500 15px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(label, cardX + 36, rowY);

    ctx.textAlign = "right";
    ctx.fillStyle = "#20283a";
    ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(truncateText(value, 42), cardX + cardW - 36, rowY);

    rowY += 18;
    ctx.strokeStyle = "#f0f2f7";
    ctx.beginPath();
    ctx.moveTo(cardX + 36, rowY);
    ctx.lineTo(cardX + cardW - 36, rowY);
    ctx.stroke();
    rowY += 34;
  }

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#8a94a6";
  ctx.font = "400 12px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("Generated locally in Finora · Not an official bank receipt", width / 2, cardY + cardH - 22);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not generate receipt image."));
    }, "image/png");
  });
}
