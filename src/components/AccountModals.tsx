import { type FormEvent, useEffect, useRef, useState } from "react";
import { createId } from "../validation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, Copy, Download, Pencil, Printer, Trash2 } from "lucide-react";
import {
  ACCOUNT_THEMES, ACCOUNT_TYPE_LABELS, buildReceiptHtml, buildTransactionsCsv, downloadBlob, downloadCsvFile,
  findAccountLabel, getAccountTheme, getTransactionReference, printHtmlDocument, renderReceiptPng,
} from "../accounts";
import { formatDate, formatMoney } from "../data";
import type { Account, AccountType, Transaction } from "../types";
import { AccountTypeIcon } from "./AccountsView";
import { CustomSelect } from "./CustomSelect";

export function AccountForm({ account, hasAccounts, onSubmit, onCancel, error }: {
  account: Account | null;
  hasAccounts: boolean;
  onSubmit: (account: Account) => void;
  onCancel: () => void;
  error: string;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [bankName, setBankName] = useState(account?.bankName ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "savings");
  const [lastFour, setLastFour] = useState(account?.lastFour ?? "");
  const [openingBalance, setOpeningBalance] = useState(account ? String(account.openingBalance) : "0");
  const [creditLimit, setCreditLimit] = useState(account?.creditLimit ? String(account.creditLimit) : "");
  const [color, setColor] = useState(account?.color ?? ACCOUNT_THEMES[0].id);
  const [isDefault, setIsDefault] = useState(account ? Boolean(account.isDefault) : !hasAccounts);
  const [localError, setLocalError] = useState("");

  const theme = getAccountTheme(color);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanLastFour = lastFour.replace(/\D/g, "").slice(0, 4);
    const opening = Number(openingBalance || 0);
    const limit = type === "credit" && creditLimit.trim() !== "" ? Number(creditLimit) : undefined;

    if (!cleanName) {
      setLocalError("Enter an account name.");
      return;
    }
    if (cleanLastFour && cleanLastFour.length !== 4) {
      setLocalError("Enter all 4 digits or leave the last-4 field blank.");
      return;
    }
    if (!Number.isFinite(opening) || opening < 0) {
      setLocalError("Enter a valid non-negative opening balance.");
      return;
    }
    if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
      setLocalError("Credit limit must be greater than zero.");
      return;
    }

    setLocalError("");
    onSubmit({
      id: account?.id || createId(),
      name: cleanName,
      bankName: bankName.trim(),
      type,
      lastFour: cleanLastFour,
      openingBalance: opening,
      ...(limit !== undefined ? { creditLimit: limit } : {}),
      color,
      isDefault,
    });
  };

  const displayError = localError || error;

  return (
    <form className="modal-form" onSubmit={handleSubmit}>
      <div
        className="account-preview-card"
        style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}
        aria-hidden="true"
      >
        <div className="bank-card-top">
          <div className="bank-card-identity">
            <span className="bank-card-icon" style={{ color: theme.accent }}>
              <AccountTypeIcon type={type} size={17} />
            </span>
            <div>
              <strong>{bankName.trim() || ACCOUNT_TYPE_LABELS[type]}</strong>
              <span>{ACCOUNT_TYPE_LABELS[type]}</span>
            </div>
          </div>
          <span className="bank-card-number">{lastFour ? `•••• ${lastFour}` : "••••"}</span>
        </div>
        <div className="account-preview-bottom">
          <strong>{name.trim() || "Account nickname"}</strong>
          <span>{formatMoney(Number.isFinite(Number(openingBalance)) ? Number(openingBalance || 0) : 0)}</span>
        </div>
      </div>

      <div className="form-grid">
        <label className="form-label full-field">
          Account name
          <input required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. HDFC Savings" autoFocus />
        </label>
        <label className="form-label">
          <span>Bank / Provider <span className="optional">(optional)</span></span>
          <input maxLength={60} value={bankName} onChange={(event) => setBankName(event.target.value)} placeholder="e.g. HDFC Bank" />
        </label>
        <div className="form-label">
          <span>Account type</span>
          <CustomSelect
            ariaLabel="Account type"
            value={type}
            onChange={(next) => setType(next as AccountType)}
            options={(Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]).map((key) => ({
              value: key,
              label: ACCOUNT_TYPE_LABELS[key],
              icon: <AccountTypeIcon type={key} size={15} />,
            }))}
          />
        </div>
        <label className="form-label">
          <span>Last 4 digits <span className="optional">(optional)</span></span>
          <input
            inputMode="numeric"
            maxLength={4}
            value={lastFour}
            onChange={(event) => setLastFour(event.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="4821"
          />
        </label>
        <label className="form-label">
          {type === "credit" ? "Opening due (₹)" : "Opening balance (₹)"}
          <input type="number" min="0" step="0.01" required value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} placeholder="0.00" />
        </label>
        {type === "credit" && (
          <label className="form-label full-field">
            Credit limit (₹) <span className="optional">(optional)</span>
            <input type="number" min="0.01" step="0.01" value={creditLimit} onChange={(event) => setCreditLimit(event.target.value)} placeholder="100000" />
          </label>
        )}
      </div>

      <div className="form-label">
        Card color
        <div className="account-color-picker" role="radiogroup" aria-label="Account card color">
          {ACCOUNT_THEMES.map((item) => (
            <button
              type="button"
              key={item.id}
              role="radio"
              aria-checked={color === item.id}
              aria-label={item.label}
              className={`account-color-swatch ${color === item.id ? "selected" : ""}`}
              style={{ background: `linear-gradient(135deg, ${item.from}, ${item.to})` }}
              onClick={() => setColor(item.id)}
            >
              {color === item.id && <Check size={14} color="#fff" />}
            </button>
          ))}
        </div>
      </div>

      <label className="setting-toggle account-default-toggle">
        <span>
          <span><b>Set as default account</b><small>Pre-selected when recording new transactions or paying bills</small></span>
        </span>
        <input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} />
      </label>

      {displayError && <p className="form-error" role="alert">{displayError}</p>}

      <div className="modal-actions">
        <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
        <button type="submit" className="button button-primary">{account ? "Save account" : "Create account"}</button>
      </div>
    </form>
  );
}

export function TransactionReceiptModal({ transaction, accounts, onEdit, onDelete, onNotify }: {
  transaction: Transaction;
  accounts: Account[];
  onEdit: (transaction: Transaction) => void;
  onDelete: (id: string) => void;
  onNotify: (message: string) => void;
}) {
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);
  const reference = getTransactionReference(transaction);
  const isIncome = transaction.type === "income";
  const isTransfer = transaction.type === "transfer";
  const sign = isIncome ? "+" : isTransfer ? "" : "−";
  const statusLabel = isIncome ? "Amount received" : isTransfer ? "Account transfer" : "Amount paid";

  const copyReference = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      onNotify("Reference ID copied");
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => { setCopied(false); copyTimerRef.current = null; }, 2000);
    } catch {
      onNotify("Could not copy reference ID");
    }
  };

  const downloadPng = async () => {
    setDownloadingPng(true);
    try {
      const blob = await renderReceiptPng(transaction, accounts);
      downloadBlob(blob, `finora-receipt-${reference.toLowerCase()}.png`);
      onNotify("Receipt image downloaded");
    } catch (caught) {
      onNotify(caught instanceof Error ? caught.message : "Could not generate receipt image");
    } finally {
      setDownloadingPng(false);
    }
  };

  const downloadCsv = () => {
    const csv = buildTransactionsCsv([transaction], accounts);
    downloadCsvFile(csv, `finora-transaction-${reference.toLowerCase()}.csv`);
    onNotify("Transaction CSV downloaded");
  };

  const printReceipt = () => {
    const html = buildReceiptHtml(transaction, accounts);
    if (!printHtmlDocument(html)) onNotify("Unable to open print preview in this browser");
  };

  return (
    <div className="receipt-view">
      <div className={`receipt-hero ${isTransfer ? "transfer" : isIncome ? "income" : "expense"}`}>
        <div className="receipt-badge">
          {isTransfer ? <ArrowLeftRight size={20} /> : isIncome ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
        </div>
        <span className="receipt-status-label">{statusLabel}</span>
        <strong className="receipt-amount">{sign}{formatMoney(transaction.amount)}</strong>
        <span className="receipt-merchant">{transaction.name}</span>
        <span className="receipt-pill"><Check size={12} /> Completed · Local record</span>
      </div>

      <dl className="receipt-meta">
        <div>
          <dt>Reference ID</dt>
          <dd className="receipt-ref">
            <span>{reference}</span>
            <button type="button" className="icon-btn small-icon-btn" onClick={() => void copyReference()} aria-label="Copy reference ID" title="Copy reference ID">
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDate(transaction.date)}</dd>
        </div>
        <div>
          <dt>{isTransfer ? "From account" : "Account"}</dt>
          <dd>{findAccountLabel(transaction.accountId, accounts)}</dd>
        </div>
        {isTransfer && (
          <div>
            <dt>To account</dt>
            <dd>{findAccountLabel(transaction.toAccountId, accounts)}</dd>
          </div>
        )}
        <div>
          <dt>Category</dt>
          <dd>{transaction.category}</dd>
        </div>
        <div>
          <dt>Payment method</dt>
          <dd>{transaction.method}</dd>
        </div>
        {transaction.upiApp && (
          <div>
            <dt>UPI app</dt>
            <dd>{transaction.upiApp}</dd>
          </div>
        )}
        {transaction.note && (
          <div>
            <dt>Notes</dt>
            <dd>{transaction.note}</dd>
          </div>
        )}
      </dl>

      <div className="receipt-download-group">
        <button type="button" className="button button-primary" onClick={() => void downloadPng()} disabled={downloadingPng}>
          <Download size={15} /> {downloadingPng ? "Preparing…" : "Receipt PNG"}
        </button>
        <button type="button" className="button button-outline" onClick={printReceipt}>
          <Printer size={15} /> PDF / Print
        </button>
        <button type="button" className="button button-outline" onClick={downloadCsv}>
          <Download size={15} /> CSV
        </button>
      </div>

      <div className="receipt-footer-actions">
        <button type="button" className="plain-link" onClick={() => onEdit(transaction)}>
          <Pencil size={13} /> Edit transaction
        </button>
        <button type="button" className="plain-link receipt-delete-link" onClick={() => onDelete(transaction.id)}>
          <Trash2 size={13} /> Delete
        </button>
      </div>
    </div>
  );
}
