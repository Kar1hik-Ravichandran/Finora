import { type FormEvent, useMemo, useState } from "react";
import {
  ArrowLeft, CheckCircle2, Eye, EyeOff, FileText, KeyRound, Landmark, Lock, Moon,
  ShieldCheck, Smartphone, Sun, UserRound,
} from "lucide-react";
import {
  findLocalAccount, getLocalAccountSecurityQuestion, loadLegacyProfile,
  resetLocalAccountPinWithSecurityAnswer,
} from "../data";

type AuthMode = "new" | "existing" | "forgot";

export function AuthScreen({
  onContinue, onClearError, onToggleTheme, error, dark,
}: {
  onContinue: (
    mode: "new" | "existing",
    email: string,
    pin: string,
    fullName: string,
    confirmPin: string,
  ) => void;
  onClearError: () => void;
  onToggleTheme: () => void;
  error: string;
  dark: boolean;
}) {
  const [mode, setMode] = useState<AuthMode>("existing");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);

  // Forgot PIN recovery flow state
  const [forgotStep, setForgotStep] = useState<"email" | "verify" | "done">("email");
  const [forgotQuestion, setForgotQuestion] = useState<string | null>(null);
  const [forgotAnswer, setForgotAnswer] = useState("");
  const [forgotNewPin, setForgotNewPin] = useState("");
  const [forgotConfirmPin, setForgotConfirmPin] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);

  const legacyProfile = useMemo(
    () => (mode === "existing" ? loadLegacyProfile(email) : null),
    [mode, email],
  );

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setPin("");
    setConfirmPin("");
    setShowPin(false);
    setForgotError("");
    setForgotStep("email");
    setForgotQuestion(null);
    setForgotAnswer("");
    setForgotNewPin("");
    setForgotConfirmPin("");
    onClearError();
  };

  const [mainBusy, setMainBusy] = useState(false);
  const handleMainSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mainBusy) return;
    setForgotError("");
    setMainBusy(true);
    try {
      if (mode === "new" || legacyProfile) {
        await onContinue(mode === "new" ? "new" : "existing", email, pin, fullName, confirmPin);
        return;
      }
      await onContinue("existing", email, pin, "", "");
    } finally {
      setMainBusy(false);
    }
  };

  const handleLookupQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setForgotError("Enter a valid email address.");
      return;
    }
    if (!findLocalAccount(normalizedEmail)) {
      setForgotError("No local account was found for this email in this browser.");
      return;
    }
    const question = getLocalAccountSecurityQuestion(normalizedEmail);
    if (!question) {
      setForgotError("This account was created before security questions were added. If you still know your PIN, sign in and set one in Settings → Security, or restore an encrypted backup.");
      return;
    }
    setForgotError("");
    setForgotQuestion(question);
    setForgotStep("verify");
  };

  const handleResetPin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setForgotError("");
    if (forgotAnswer.trim().length < 2) {
      setForgotError("Enter your security question answer.");
      return;
    }
    if (!/^\d{4}$/.test(forgotNewPin)) {
      setForgotError("Your new PIN must contain exactly four digits.");
      return;
    }
    if (forgotNewPin !== forgotConfirmPin) {
      setForgotError("The new PINs do not match.");
      return;
    }
    setForgotBusy(true);
    try {
      const result = await resetLocalAccountPinWithSecurityAnswer(email, forgotAnswer, forgotNewPin);
      if (result === "updated") {
        setForgotStep("done");
        setPin("");
        setConfirmPin("");
        setForgotAnswer("");
        setForgotNewPin("");
        setForgotConfirmPin("");
      } else if (result === "wrong_answer") {
        setForgotError("That answer does not match our saved record. Try again (case-insensitive).");
      } else if (result === "no_question") {
        setForgotError("No recovery question is set for this account.");
      } else {
        setForgotError("No local account was found for this email.");
      }
    } catch (caught) {
      setForgotError(caught instanceof Error ? caught.message : "Could not reset your PIN.");
    } finally {
      setForgotBusy(false);
    }
  };

  const activeError = forgotError || error;

  return (
    <main className={`onboarding-shell auth-v2 ${dark ? "dark" : ""}`}>
      <div className="auth-ambient" aria-hidden="true" />
      <header className="onboarding-brand">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <path d="M11 28v-7m8 7V17m8 11V11" stroke="#17334A" strokeWidth="2.8" strokeLinecap="round" />
              <path d="m10 17 7-5 6 2 8-7m0 0h-5m5 0v5" stroke="#137A5B" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="brand-wordmark">Finora<span className="brand-dot">.</span></span>
        </div>
        <div className="auth-header-right">
          <span className="auth-tagline">Personal finance, made clearer.</span>
          <button
            type="button"
            className="icon-btn auth-theme-toggle"
            onClick={onToggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </header>

      <section className="onboarding-layout">
        <div className="onboarding-copy">
          <div className="eyebrow auth-eyebrow">WELCOME TO FINORA</div>
          <h1>A calmer way to stay on top of your money.</h1>
          <p>Track accounts, UPI payments, budgets, goals, and bills in one private workspace stored right in your browser.</p>

          <div className="auth-feature-grid">
            <div className="auth-feature-card">
              <span className="auth-feature-icon"><Landmark size={16} /></span>
              <div>
                <strong>Multiple accounts</strong>
                <span>Live balances &amp; transfers</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <span className="auth-feature-icon mint"><Smartphone size={16} /></span>
              <div>
                <strong>UPI app tracking</strong>
                <span>GPay, PhonePe, Paytm &amp; more</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <span className="auth-feature-icon amber"><FileText size={16} /></span>
              <div>
                <strong>Receipts &amp; statements</strong>
                <span>Export PNG, PDF, or CSV</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <span className="auth-feature-icon violet"><Lock size={16} /></span>
              <div>
                <strong>Encrypted backups</strong>
                <span>AES-256 local protection</span>
              </div>
            </div>
          </div>
        </div>

        <div className="panel onboarding-card auth-card-v2">
          {mode !== "forgot" ? (
            <>
              <div className="onboarding-card-heading">
                <div className="onboarding-icon"><UserRound size={20} /></div>
                <div>
                  <h2>{mode === "new" ? "Create your account" : "Welcome back"}</h2>
                  <p>{mode === "new" ? "Start tracking with your own local workspace." : "Log in to continue to your saved data."}</p>
                </div>
              </div>

              <div className="auth-tabs" role="tablist" aria-label="Account type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "new"}
                  className={mode === "new" ? "selected" : ""}
                  onClick={() => switchMode("new")}
                >
                  New user
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "existing"}
                  className={mode === "existing" ? "selected" : ""}
                  onClick={() => switchMode("existing")}
                >
                  Existing user
                </button>
              </div>

              <form className="modal-form auth-form" onSubmit={handleMainSubmit}>
                {mode === "new" && (
                  <label className="form-label">
                    <span>Full name</span>
                    <input
                      name="fullName"
                      autoComplete="name"
                      required
                      maxLength={80}
                      value={fullName}
                      onChange={(event) => { setFullName(event.target.value); if (error) onClearError(); }}
                      placeholder="Your name"
                      autoFocus
                    />
                  </label>
                )}

                <label className="form-label">
                  <span>Email address</span>
                  <input
                    name="email"
                    autoComplete="email"
                    required
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => { setEmail(event.target.value); if (error) onClearError(); }}
                    placeholder="you@example.com"
                  />
                </label>

                <div className={mode === "new" || legacyProfile ? "form-grid auth-pin-grid" : ""}>
                  <label className="form-label">
                    <span className="auth-pin-label-row">
                      <span>4-digit PIN</span>
                      {!(mode === "new" || legacyProfile) && (
                        <button type="button" className="plain-link auth-show-pin" onClick={() => setShowPin(!showPin)}>
                          {showPin ? <EyeOff size={12} /> : <Eye size={12} />} {showPin ? "Hide" : "Show"}
                        </button>
                      )}
                    </span>
                    <input
                      name="pin"
                      autoComplete={mode === "new" || legacyProfile ? "new-password" : "current-password"}
                      required
                      type={showPin ? "text" : "password"}
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      minLength={4}
                      maxLength={4}
                      value={pin}
                      onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                      aria-describedby="pin-help"
                      placeholder="••••"
                    />
                  </label>

                  {(mode === "new" || legacyProfile) && (
                    <label className="form-label">
                      <span className="auth-pin-label-row">
                        <span>Confirm PIN</span>
                        <button type="button" className="plain-link auth-show-pin" onClick={() => setShowPin(!showPin)}>
                          {showPin ? <EyeOff size={12} /> : <Eye size={12} />} {showPin ? "Hide" : "Show"}
                        </button>
                      </span>
                      <input
                        name="confirmPin"
                        required
                        type={showPin ? "text" : "password"}
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        minLength={4}
                        maxLength={4}
                        value={confirmPin}
                        onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder="••••"
                      />
                    </label>
                  )}
                </div>

                {mode === "existing" && !legacyProfile && (
                  <div className="auth-forgot-row">
                    <button type="button" className="plain-link auth-forgot-link" onClick={() => switchMode("forgot")}>
                      <KeyRound size={12} /> Forgot PIN?
                    </button>
                  </div>
                )}

                {legacyProfile && (
                  <p className="legacy-account-note">An older profile with saved data was found for this email. Set a PIN to keep using that workspace.</p>
                )}

                <p id="pin-help" className="auth-pin-help">Use a PIN you don’t use for banking. This local PIN is not an online password.</p>
                {activeError && <p className="form-error" role="alert">{activeError}</p>}

                <div className="modal-actions">
                  <button className="button button-primary auth-submit" type="submit" disabled={mainBusy}>
                    {mainBusy ? "Signing in…" : mode === "new" ? "Create account" : legacyProfile ? "Set PIN & open workspace" : "Log in"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="auth-forgot-panel">
              <button type="button" className="plain-link auth-back-link" onClick={() => switchMode("existing")}>
                <ArrowLeft size={14} /> Back to log in
              </button>

              <div className="onboarding-card-heading">
                <div className="onboarding-icon recovery"><KeyRound size={20} /></div>
                <div>
                  <h2>Reset your PIN</h2>
                  <p>
                    {forgotStep === "email"
                      ? "Enter your account email to view your security question."
                      : forgotStep === "verify"
                        ? "Answer your saved security question to set a new PIN."
                        : "Your local PIN has been updated."}
                  </p>
                </div>
              </div>

              {forgotStep === "email" && (
                <form className="modal-form auth-form" onSubmit={handleLookupQuestion}>
                  <label className="form-label">
                    <span>Email address</span>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => { setEmail(event.target.value); if (forgotError) setForgotError(""); }}
                      placeholder="you@example.com"
                      autoFocus
                    />
                  </label>
                  {forgotError && <p className="form-error" role="alert">{forgotError}</p>}
                  <div className="modal-actions">
                    <button className="button button-primary auth-submit" type="submit">Continue</button>
                  </div>
                </form>
              )}

              {forgotStep === "verify" && (
                <form className="modal-form auth-form" onSubmit={(event) => void handleResetPin(event)}>
                  <div className="auth-question-display">
                    <small>Security question for {email.trim().toLowerCase()}</small>
                    <strong>{forgotQuestion}</strong>
                  </div>
                  <label className="form-label">
                    <span>Your answer</span>
                    <input
                      required
                      maxLength={120}
                      value={forgotAnswer}
                      onChange={(event) => { setForgotAnswer(event.target.value); if (forgotError) setForgotError(""); }}
                      placeholder="Enter your answer (case-insensitive)"
                      autoFocus
                    />
                  </label>
                  <div className="form-grid auth-pin-grid">
                    <label className="form-label">
                      <span className="auth-pin-label-row">
                        <span>New PIN</span>
                        <button type="button" className="plain-link auth-show-pin" onClick={() => setShowPin(!showPin)}>
                          {showPin ? <EyeOff size={12} /> : <Eye size={12} />} {showPin ? "Hide" : "Show"}
                        </button>
                      </span>
                      <input
                        required
                        type={showPin ? "text" : "password"}
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        minLength={4}
                        maxLength={4}
                        value={forgotNewPin}
                        onChange={(event) => setForgotNewPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder="••••"
                      />
                    </label>
                    <label className="form-label">
                      <span>Confirm PIN</span>
                      <input
                        required
                        type={showPin ? "text" : "password"}
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        minLength={4}
                        maxLength={4}
                        value={forgotConfirmPin}
                        onChange={(event) => setForgotConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder="••••"
                      />
                    </label>
                  </div>
                  {forgotError && <p className="form-error" role="alert">{forgotError}</p>}
                  <div className="modal-actions">
                    <button className="button button-primary auth-submit" type="submit" disabled={forgotBusy}>
                      {forgotBusy ? "Resetting…" : "Reset PIN"}
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === "done" && (
                <div className="auth-reset-success">
                  <div className="auth-reset-success-icon"><CheckCircle2 size={28} /></div>
                  <h3>PIN reset complete!</h3>
                  <p>You can now log in to your saved workspace using your new 4-digit PIN.</p>
                  <button type="button" className="button button-primary auth-submit" onClick={() => switchMode("existing")}>
                    Go to log in
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="onboarding-privacy">
            <ShieldCheck size={15} />
            <span>Local browser sign-in only. Your PIN &amp; security answer hashes stay on this device; this is not cloud authentication.</span>
          </div>
        </div>
      </section>
      <footer className="onboarding-footer">Finora · Personal finance workspace</footer>
    </main>
  );
}
