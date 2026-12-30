import { type FormEvent, useState } from "react";
import { KeyRound, Landmark, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { SECURITY_QUESTIONS } from "../data";
import { CustomSelect } from "./CustomSelect";

export function WelcomeModal({
  fullName, onSave, onSkip,
}: {
  fullName: string;
  onSave: (question: string, answer: string) => Promise<void>;
  onSkip: () => void;
}) {
  const [question, setQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const firstName = fullName.trim().split(/\s+/)[0] || "there";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (answer.trim().length < 2) {
      setError("Enter an answer with at least 2 characters.");
      return;
    }
    setBusy(true);
    try {
      await onSave(question, answer);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your recovery question.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="modal-form welcome-modal-form" onSubmit={(event) => void handleSubmit(event)}>
      <div className="welcome-hero">
        <div className="welcome-badge"><Sparkles size={20} /></div>
        <h3>Welcome to Finora, {firstName}!</h3>
        <p>Your private workspace is ready. We’ve added sample accounts and transactions so you can explore right away—they clear automatically on your first edit.</p>
        <div className="welcome-highlights">
          <span><Landmark size={13} /> Accounts</span>
          <span><Smartphone size={13} /> UPI tracking</span>
          <span><ShieldCheck size={13} /> Encrypted backups</span>
        </div>
      </div>

      <div className="welcome-recovery-card">
        <div className="auth-recovery-head">
          <KeyRound size={14} />
          <span>Set up a PIN recovery question</span>
        </div>
        <p className="welcome-recovery-note">
          Since your data stays locally in this browser, this question helps you reset your 4-digit PIN if you ever forget it.
        </p>

        <div className="form-label">
          <span>Security question</span>
          <CustomSelect
            ariaLabel="Security question"
            value={question}
            onChange={setQuestion}
            options={SECURITY_QUESTIONS.map((q) => ({ value: q, label: q }))}
          />
        </div>

        <label className="form-label" style={{ marginBottom: 0 }}>
          <span>Your answer</span>
          <input
            required
            maxLength={120}
            value={answer}
            onChange={(event) => { setAnswer(event.target.value); if (error) setError(""); }}
            placeholder="Case-insensitive answer"
            autoFocus
          />
        </label>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="modal-actions welcome-actions">
        <button type="button" className="button button-outline" onClick={onSkip} disabled={busy}>
          Skip for now
        </button>
        <button type="submit" className="button button-primary" disabled={busy}>
          {busy ? "Saving…" : "Save & get started"}
        </button>
      </div>
    </form>
  );
}
