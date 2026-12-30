import { describe, expect, it } from "vitest";
import {
  buildAccountStatementCsv, buildReceiptHtml, buildStatementHtml, buildTransactionsCsv,
  escapeHtml, formatMaskedAccount, getAccountStatementRows, getAccountSummary,
  getDefaultAccountId, getTotalAccountTotals, getTransactionReference,
} from "./accounts";
import { initialData } from "./data";
import type { Account, Transaction } from "./types";

const savings: Account = {
  id: "acc-sav",
  name: "HDFC Savings",
  bankName: "HDFC Bank",
  type: "savings",
  lastFour: "4821",
  openingBalance: 10000,
  color: "navy",
  isDefault: true,
};

const cash: Account = {
  id: "acc-cash",
  name: "Cash Wallet",
  bankName: "Wallet",
  type: "cash",
  lastFour: "",
  openingBalance: 500,
  color: "emerald",
};

const card: Account = {
  id: "acc-cc",
  name: "ICICI Card",
  bankName: "ICICI Bank",
  type: "credit",
  lastFour: "9034",
  openingBalance: 1000,
  creditLimit: 50000,
  color: "indigo",
};

const accounts = [savings, cash, card];

// Newest first (matches App state ordering)
const transactions: Transaction[] = [
  { id: "t4", name: "Card payment", category: "Credit card payment", type: "transfer", amount: 1500, date: "2026-12-10", method: "Bank transfer", note: "", accountId: "acc-sav", toAccountId: "acc-cc", referenceId: "TRF-004" },
  { id: "t3", name: "Dinner", category: "Food & groceries", type: "expense", amount: 2000, date: "2026-12-08", method: "Credit card", note: "Friends", accountId: "acc-cc", referenceId: "CC-003" },
  { id: "t2", name: "ATM withdrawal", category: "Cash withdrawal", type: "transfer", amount: 1000, date: "2026-12-05", method: "Bank transfer", note: "", accountId: "acc-sav", toAccountId: "acc-cash", referenceId: "ATM-002" },
  { id: "t1", name: "Bonus", category: "Salary", type: "income", amount: 5000, date: "2026-12-01", method: "Bank transfer", note: "", accountId: "acc-sav", referenceId: "NEFT-001" },
];

describe("accounts balance and transfer math", () => {
  it("computes deposit, cash, and credit card summaries accurately", () => {
    // Savings: 10000 + 5000 - 1000 - 1500 = 12500
    expect(getAccountSummary(savings, transactions)).toEqual({
      balance: 12500,
      availableCredit: undefined,
      totalCredits: 5000,
      totalDebits: 2500,
      transactionCount: 3,
    });

    // Cash: 500 + 1000 = 1500
    expect(getAccountSummary(cash, transactions)).toEqual({
      balance: 1500,
      availableCredit: undefined,
      totalCredits: 1000,
      totalDebits: 0,
      transactionCount: 1,
    });

    // Credit card due: 1000 + 2000 - 1500 = 1500 (available: 48500)
    expect(getAccountSummary(card, transactions)).toEqual({
      balance: 1500,
      availableCredit: 48500,
      totalCredits: 1500,
      totalDebits: 2000,
      transactionCount: 2,
    });

    // Net totals: assets (12500 + 1500 = 14000) - credit due (1500) = 12500
    expect(getTotalAccountTotals(accounts, transactions)).toEqual({
      totalAssets: 14000,
      totalCreditDue: 1500,
      netBalance: 12500,
    });
  });

  it("computes running balances newest-first in the account passbook", () => {
    const rows = getAccountStatementRows(savings, transactions);
    expect(rows.map((row) => ({
      id: row.transaction.id,
      dir: row.direction,
      bal: row.runningBalance,
    }))).toEqual([
      { id: "t4", dir: "debit", bal: 12500 },
      { id: "t2", dir: "debit", bal: 14000 },
      { id: "t1", dir: "credit", bal: 15000 },
    ]);
  });

  it("formats masked numbers, default accounts, and fallback reference IDs", () => {
    expect(formatMaskedAccount(savings)).toBe("•••• 4821");
    expect(formatMaskedAccount(cash)).toBe("Cash wallet");
    expect(getDefaultAccountId(accounts)).toBe("acc-sav");
    expect(getTransactionReference(transactions[0])).toBe("TRF-004");
    expect(getTransactionReference({ ...transactions[0], referenceId: undefined })).toBe("FIN-20261210-T4");
  });

  it("links all initial demo transactions to existing demo accounts", () => {
    const demoAccounts = initialData.accounts ?? [];
    expect(demoAccounts.length).toBeGreaterThanOrEqual(2);
    const ids = new Set(demoAccounts.map((item) => item.id));
    for (const tx of initialData.transactions) {
      expect(tx.accountId && ids.has(tx.accountId)).toBe(true);
    }
  });
});

describe("receipt and statement exports", () => {
  it("neutralizes spreadsheet formula prefixes in CSV exports", () => {
    const malicious: Transaction = {
      id: "evil",
      name: "=SUM(A1:A2)",
      category: "Other",
      type: "expense",
      amount: 100,
      date: "2026-12-12",
      method: "UPI",
      note: "+cmd",
      accountId: "acc-sav",
    };
    const csv = buildTransactionsCsv([malicious], accounts);
    expect(csv).toContain(`"'=SUM(A1:A2)"`);
    expect(csv).toContain(`"'+cmd"`);

    const rows = getAccountStatementRows(savings, [malicious]);
    const statementCsv = buildAccountStatementCsv(savings, rows, accounts);
    expect(statementCsv).toContain("Opening balance (INR)");
    expect(statementCsv).toContain(`"'=SUM(A1:A2)"`);
  });

  it("escapes HTML in printable receipts and statements", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    const xssTx: Transaction = {
      id: "xss",
      name: `<img src=x onerror=alert(1)>`,
      category: "Other",
      type: "expense",
      amount: 50,
      date: "2026-12-12",
      method: "UPI",
      note: `<b>note</b>`,
      accountId: "acc-sav",
    };
    const receiptHtml = buildReceiptHtml(xssTx, accounts);
    expect(receiptHtml).not.toContain("<img src=x");
    expect(receiptHtml).toContain("&lt;img src=x onerror=alert(1)&gt;");

    const rows = getAccountStatementRows(savings, [xssTx]);
    const statementHtml = buildStatementHtml(savings, rows, accounts, getAccountSummary(savings, [xssTx]));
    expect(statementHtml).not.toContain("<img src=x");
    expect(statementHtml).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("includes optional UPI app in CSV, statement, and escaped HTML receipts", () => {
    const upiTx: Transaction = {
      id: "upi-1",
      name: "Tea stall",
      category: "Food & groceries",
      type: "expense",
      amount: 30,
      date: "2026-12-15",
      method: "UPI",
      upiApp: "GPay",
      note: "",
      accountId: "acc-sav",
    };
    const csv = buildTransactionsCsv([upiTx], accounts);
    expect(csv).toContain(`"UPI app"`);
    expect(csv).toContain(`"GPay"`);

    const rows = getAccountStatementRows(savings, [upiTx]);
    const statementCsv = buildAccountStatementCsv(savings, rows, accounts);
    expect(statementCsv).toContain(`"UPI (GPay)"`);

    const receiptHtml = buildReceiptHtml(upiTx, accounts);
    expect(receiptHtml).toContain("UPI app");
    expect(receiptHtml).toContain("GPay");
  });
});
