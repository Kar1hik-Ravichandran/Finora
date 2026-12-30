import { type FormEvent, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";
import { formatMaskedAccount, getDefaultAccountId } from "../accounts";
import { formatDate, formatMoney, localDateKey } from "../data";
import type { Account, Bill } from "../types";
import { AccountTypeIcon } from "./AccountsView";
import { CustomSelect } from "./CustomSelect";

export type PayBillDetails = {
  accountId?: string;
  method: string;
  upiApp?: string;
  date: string;
  referenceId?: string;
};

const PAYMENT_METHODS = ["UPI", "Bank transfer", "Credit card", "Debit card", "Cash"] as const;

function defaultMethodForAccount(account: Account | undefined) {
  if (!account) return "UPI";
  if (account.type === "credit") return "Credit card";
  if (account.type === "cash") return "Cash";
  return "UPI";
}

export function PayBillModal({
  bill,
  due,
  accounts,
  upiApps,
  onSubmit,
  onCancel,
  error,
}: {
  bill: Bill;
  due: string;
  accounts: Account[];
  upiApps: string[];
  onSubmit: (details: PayBillDetails) => void;
  onCancel: () => void;
  error: string;
}) {
  const initialAccountId = getDefaultAccountId(accounts) ?? "";
  const initialAccount = accounts.find((item) => item.id === initialAccountId);
  const [accountId, setAccountId] = useState(initialAccountId);
  const [method, setMethod] = useState<string>(() => defaultMethodForAccount(initialAccount));
  const [selectedUpiApp, setSelectedUpiApp] = useState("");
  const [customUpiApp, setCustomUpiApp] = useState("");
  const [date, setDate] = useState(localDateKey());
  const [referenceId, setReferenceId] = useState("");
  const [localError, setLocalError] = useState("");

  const handleAccountChange = (nextId: string) => {
    setAccountId(nextId);
    const picked = accounts.find((item) => item.id === nextId);
    setMethod(defaultMethodForAccount(picked));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!date) {
      setLocalError("Choose the payment date.");
      return;
    }
    const upiApp = method === "UPI"
      ? (selectedUpiApp === "__other__" ? customUpiApp.trim() : selectedUpiApp.trim()) || undefined
      : undefined;
    if (method === "UPI" && selectedUpiApp === "__other__" && !upiApp) {
      setLocalError("Enter the UPI app name or choose Not specified.");
      return;
    }
    setLocalError("");
    onSubmit({
      accountId: accountId || undefined,
      method,
      upiApp,
      date,
      referenceId: referenceId.trim() || undefined,
    });
  };

  const activeError = localError || error;

  return (
    <form className="modal-form pay-bill-form" onSubmit={handleSubmit}>
      <div className="pay-bill-summary">
        <div>
          <strong>{bill.name}</strong>
          <span>{bill.category} · {bill.frequency} · Due {formatDate(due)}</span>
        </div>
        <strong className="pay-bill-amount">{formatMoney(bill.amount)}</strong>
      </div>

      <div className="form-grid">
        {accounts.length > 0 && (
          <div className="form-label full-field">
            <span>Debit from account</span>
            <CustomSelect
              name="accountId"
              ariaLabel="Debit from account"
              value={accountId}
              onChange={handleAccountChange}
              options={[
                ...accounts.map((acc) => ({
                  value: acc.id,
                  label: acc.name,
                  description: formatMaskedAccount(acc),
                  icon: <AccountTypeIcon type={acc.type} size={14} />,
                })),
                { value: "", label: "Unassigned (no account)" },
              ]}
            />
          </div>
        )}

        <div className="form-label">
          <span>Payment method</span>
          <CustomSelect
            name="method"
            ariaLabel="Payment method"
            value={method}
            onChange={setMethod}
            options={PAYMENT_METHODS.map((item) => ({ value: item, label: item }))}
          />
        </div>

        <label className="form-label">
          <span>Payment date</span>
          <input
            type="date"
            name="date"
            required
            value={date}
            onChange={(event) => { setDate(event.target.value); setLocalError(""); }}
          />
        </label>

        {method === "UPI" && (
          <div className="form-label full-field">
            <span>UPI app <small className="optional-label">(optional)</small></span>
            <CustomSelect
              name="upiApp"
              ariaLabel="UPI app"
              value={selectedUpiApp}
              onChange={setSelectedUpiApp}
              options={[
                { value: "", label: "Not specified" },
                ...upiApps.map((app) => ({ value: app, label: app })),
                { value: "__other__", label: "+ Other (add custom app)" },
              ]}
            />
          </div>
        )}

        {method === "UPI" && selectedUpiApp === "__other__" && (
          <label className="form-label full-field">
            <span>Custom UPI app name</span>
            <input
              type="text"
              maxLength={40}
              required
              placeholder="e.g. Navi UPI, Slice, Jupiter"
              value={customUpiApp}
              onChange={(event) => { setCustomUpiApp(event.target.value); setLocalError(""); }}
            />
          </label>
        )}

        <label className="form-label full-field">
          <span>Reference ID <small className="optional-label">(optional — auto-generated if empty)</small></span>
          <input
            type="text"
            maxLength={60}
            placeholder="e.g. UPI-436120987654"
            value={referenceId}
            onChange={(event) => setReferenceId(event.target.value)}
          />
        </label>
      </div>

      <p className="pay-bill-note">
        <ShieldCheck size={14} />
        <span>Records this expense locally on the selected account. Finora does not make real payments.</span>
      </p>

      {activeError && <p className="form-error" role="alert">{activeError}</p>}

      <div className="modal-actions">
        <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
        <button type="submit" className="button button-primary">
          <Check size={15} /> Mark paid &amp; record
        </button>
      </div>
    </form>
  );
}
