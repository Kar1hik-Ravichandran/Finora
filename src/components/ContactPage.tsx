import { type FormEvent, useMemo, useState } from "react";
import {
  Bug, Check, CheckCircle2, Copy, Eye, EyeOff, FileText, HelpCircle, Lightbulb, Mail, MessageSquareHeart, Send, ShieldCheck,
} from "lucide-react";
import {
  CONTACT_EMAIL, createContactMailto, createGmailComposeUrl, formatContactBody, formatContactPlainText, formatContactSubject, getBasicDiagnostics,
} from "../contact";
import type { UserProfile } from "../types";

const TOPICS = [
  {
    value: "Question",
    label: "Question",
    icon: HelpCircle,
    placeholder: "Ask anything about using Finora...",
    starter: "",
  },
  {
    value: "Bug report",
    label: "Bug report",
    icon: Bug,
    placeholder: "Describe what happened and how to reproduce it...",
    starter: "What happened:\n\nSteps to reproduce:\n1. \n2. \n\nExpected behavior:\n",
  },
  {
    value: "Feature request",
    label: "Feature request",
    icon: Lightbulb,
    placeholder: "Share the feature you'd like and how it would help you...",
    starter: "Problem or goal:\n\nSuggested idea:\n\nHow it would help:\n",
  },
  {
    value: "Feedback",
    label: "Feedback",
    icon: MessageSquareHeart,
    placeholder: "Tell us what you love or what could be better...",
    starter: "",
  },
] as const;

const MIN_MESSAGE_LENGTH = 10;
const MAX_MESSAGE_LENGTH = 5000;

export function ContactPage({ profile, theme, onNotify }: {
  profile: UserProfile;
  theme: "light" | "dark";
  onNotify: (message: string) => void;
}) {
  const [name, setName] = useState(profile.fullName);
  const [email, setEmail] = useState(profile.email);
  const [topic, setTopic] = useState<string>("Question");
  const [message, setMessage] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(false);
  const [diagnosticsManuallyChanged, setDiagnosticsManuallyChanged] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState("");
  const [draftOpened, setDraftOpened] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeTopic = TOPICS.find((item) => item.value === topic) ?? TOPICS[0];
  const diagnostics = useMemo(
    () => (includeDiagnostics ? getBasicDiagnostics(theme) : undefined),
    [includeDiagnostics, theme],
  );
  const previewDraft = useMemo(
    () => ({
      name: name.trim() || "Your name",
      email: email.trim() || "you@example.com",
      topic,
      message: message.trim() || "(Your message will appear here)",
      diagnostics,
      sentAt: new Date(),
    }),
    [name, email, topic, message, diagnostics],
  );
  const previewSubject = formatContactSubject(previewDraft.topic, message.trim() ? previewDraft.message : undefined);
  const previewBody = formatContactBody(previewDraft);

  const validate = () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();
    if (!cleanName) {
      setError("Enter your name before sending.");
      return null;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid reply-to email address.");
      return null;
    }
    if (cleanMessage.length < MIN_MESSAGE_LENGTH) {
      setError(`Write at least ${MIN_MESSAGE_LENGTH} characters so we have enough detail to help.`);
      return null;
    }
    setError("");
    return { name: cleanName, email: cleanEmail, topic, message: cleanMessage, diagnostics, sentAt: new Date() };
  };

  const handleMailtoSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = validate();
    if (!payload) return;
    const mailtoUrl = createContactMailto(payload);
    if (mailtoUrl.length > 1800) {
      onNotify("Message is long — some email apps may trim it. Copy draft or use Gmail if needed.");
    } else {
      onNotify("Opening email draft…");
    }
    window.location.href = mailtoUrl;
    setDraftOpened(true);
  };

  const handleOpenGmail = () => {
    const payload = validate();
    if (!payload) return;
    const url = createGmailComposeUrl(payload);
    const popup = window.open(url, "_blank", "noopener,noreferrer");
    if (!popup) {
      onNotify("Pop-up blocked by browser — please allow pop-ups or copy the draft.");
      return;
    }
    setDraftOpened(true);
    onNotify("Opened Gmail compose draft");
  };

  const handleCopyDraft = async () => {
    const payload = validate();
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(formatContactPlainText(payload));
      setCopied(true);
      onNotify("Message draft copied to clipboard");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify("Could not copy message in this browser");
    }
  };

  const handleReset = () => {
    setMessage("");
    setTopic("Question");
    setIncludeDiagnostics(false);
    setDiagnosticsManuallyChanged(false);
    setShowPreview(false);
    setError("");
    setDraftOpened(false);
  };

  const trimmedLength = message.trim().length;
  const remaining = MAX_MESSAGE_LENGTH - message.length;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">GET IN TOUCH</div>
          <h1>Contact</h1>
          <p>Share a question, report a problem, or suggest an improvement.</p>
        </div>
      </div>

      <div className="contact-layout">
        <section className="panel contact-form-panel">
          <div className="contact-panel-heading">
            <div className="contact-panel-icon"><Mail size={19} /></div>
            <div>
              <h2>Send a message</h2>
              <p>Prepare your note in your email app, open it in Gmail, or copy it directly.</p>
            </div>
          </div>

          <form className="contact-form" onSubmit={handleMailtoSubmit} noValidate>
            <div className="form-label">
              <span>What is this about?</span>
              <div className="contact-topic-grid" role="radiogroup" aria-label="Message topic">
                {TOPICS.map(({ value, label, icon: Icon }) => {
                  const active = topic === value;
                  return (
                    <button
                      type="button"
                      key={value}
                      role="radio"
                      aria-checked={active}
                      className={`contact-topic-chip ${active ? "is-selected" : ""}`}
                      onClick={() => {
                        setTopic(value);
                        if (!diagnosticsManuallyChanged) {
                          setIncludeDiagnostics(value === "Bug report");
                        }
                      }}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-grid">
              <label className="form-label">
                <span>Your name</span>
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(event) => { setName(event.target.value); if (error) setError(""); }}
                />
              </label>
              <label className="form-label">
                <span>Your email</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => { setEmail(event.target.value); if (error) setError(""); }}
                />
              </label>
            </div>

            <label className="form-label">
              <span className="contact-label-row">
                <span>Message</span>
                <span className="contact-label-meta">
                  {activeTopic.starter && !message.trim() && (
                    <button
                      type="button"
                      className="plain-link contact-starter-btn"
                      onClick={() => { setMessage(activeTopic.starter); setError(""); setDraftOpened(false); }}
                    >
                      <FileText size={12} /> Use template
                    </button>
                  )}
                  <small className={remaining < 200 ? "contact-count-warn" : ""}>
                    {trimmedLength < MIN_MESSAGE_LENGTH
                      ? `${trimmedLength}/${MIN_MESSAGE_LENGTH} min`
                      : `${message.length}/${MAX_MESSAGE_LENGTH}`}
                  </small>
                </span>
              </span>
              <textarea
                name="message"
                required
                maxLength={MAX_MESSAGE_LENGTH}
                rows={6}
                value={message}
                onChange={(event) => { setMessage(event.target.value); if (error) setError(""); setDraftOpened(false); }}
                placeholder={activeTopic.placeholder}
              />
            </label>

            <label className="setting-toggle contact-diagnostics-toggle">
              <span>
                <span>
                  <b>Include basic device info</b>
                  <small>Adds platform, viewport, display mode, and theme — never your financial data</small>
                </span>
              </span>
              <input
                type="checkbox"
                checked={includeDiagnostics}
                onChange={(event) => {
                  setDiagnosticsManuallyChanged(true);
                  setIncludeDiagnostics(event.currentTarget.checked);
                }}
              />
            </label>

            {includeDiagnostics && diagnostics && (
              <pre className="contact-diagnostics-preview" aria-label="Included device info">
                {diagnostics}
              </pre>
            )}

            <div className="contact-preview-toggle-row">
              <button
                type="button"
                className="plain-link contact-preview-toggle"
                aria-expanded={showPreview}
                onClick={() => setShowPreview((open) => !open)}
              >
                {showPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{showPreview ? "Hide email preview" : "Preview email draft"}</span>
              </button>
            </div>

            {showPreview && (
              <div className="contact-email-preview" aria-label="Email draft preview">
                <div className="contact-email-preview-head">
                  <div><strong>To</strong><span>{CONTACT_EMAIL}</span></div>
                  <div><strong>Subject</strong><span>{previewSubject}</span></div>
                </div>
                <pre className="contact-email-preview-body">{previewBody}</pre>
              </div>
            )}

            {error && <p className="form-error" role="alert">{error}</p>}

            {draftOpened && (
              <div className="contact-success-banner" role="status">
                <CheckCircle2 size={16} />
                <span>
                  <strong>Draft ready!</strong> If your mail app didn’t open,{" "}
                  <button type="button" className="plain-link contact-inline-link" onClick={handleOpenGmail}>open in Gmail</button>{" "}
                  or copy the draft.
                </span>
                <button type="button" className="plain-link" onClick={handleReset}>Clear</button>
              </div>
            )}

            <div className="contact-form-footer">
              <p className="contact-privacy-inline">
                <ShieldCheck size={14} /> Your transactions, accounts, and PIN are never included.
              </p>
              <div className="contact-actions">
                <button type="button" className="button button-outline" onClick={() => void handleCopyDraft()}>
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy draft"}
                </button>
                <button className="button button-primary" type="submit">
                  <Send size={14} /> Open email app
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
