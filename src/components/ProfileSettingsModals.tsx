import { type FormEvent, useMemo, useState } from "react";
import {
  BellRing, Camera, Check, Download, Eye, EyeOff, HardDrive, KeyRound, Lock, LogOut,
  Moon, Palette, ShieldCheck, SlidersHorizontal, Sun, Trash2, Upload, Wallet,
} from "lucide-react";
import { defaultSettings, hasActiveAccountSecurityQuestion, SECURITY_QUESTIONS } from "../data";
import type { FinanceData, UserProfile, UserSettings } from "../types";
import { CustomSelect } from "./CustomSelect";

const PROFILE_PHOTO_MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const PROFILE_PHOTO_TARGET_PX = 256;

async function compressProfilePhoto(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read that image. Try another file."));
    };
    reader.onerror = () => reject(new Error("Could not read that image. Try another file."));
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load that image. Try another file."));
    img.src = dataUrl;
  });

  const scale = Math.min(1, PROFILE_PHOTO_TARGET_PX / Math.max(image.width || 1, image.height || 1));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(image, 0, 0, width, height);

  const webp = canvas.toDataURL("image/webp", 0.85);
  if (webp.startsWith("data:image/webp;base64,")) return webp;
  return canvas.toDataURL("image/jpeg", 0.85);
}

function AvatarDisplay({ name, photoDataUrl }: { name: string; photoDataUrl?: string }) {
  return photoDataUrl ? <img src={photoDataUrl} alt="" /> : (name.trim().charAt(0).toUpperCase() || "?");
}

function estimateFinoraStorageBytes() {
  try {
    let bytes = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || (!key.startsWith("finora-") && !key.startsWith("paisa-"))) continue;
      const value = localStorage.getItem(key) ?? "";
      bytes += (key.length + value.length) * 2;
    }
    return bytes;
  } catch {
    return 0;
  }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UpgradedProfileForm({
  profile, data, onSave, onCancel, onOpenSettings, onLogout, error,
}: {
  profile: UserProfile;
  data: FinanceData;
  onSave: (profile: UserProfile) => void;
  onCancel: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  error: string;
}) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.photoDataUrl ?? "");
  const [photoError, setPhotoError] = useState("");
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const isDirty =
    fullName.trim() !== profile.fullName
    || phone.trim() !== profile.phone
    || photoDataUrl !== (profile.photoDataUrl ?? "");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({
      fullName: fullName.trim(),
      email: profile.email,
      phone: phone.trim(),
      ...(photoDataUrl ? { photoDataUrl } : {}),
    });
  };

  const changePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) {
      setPhotoError("Choose an image smaller than 8 MB.");
      return;
    }
    setProcessingPhoto(true);
    try {
      const compressed = await compressProfilePhoto(file);
      if (compressed.length > 1_500_000) {
        setPhotoError("That image is too large even after resizing. Try another photo.");
        return;
      }
      setPhotoDataUrl(compressed);
      setPhotoError("");
    } catch (caught) {
      setPhotoError(caught instanceof Error ? caught.message : "Could not read that image.");
    } finally {
      setProcessingPhoto(false);
    }
  };

  const stats = [
    { label: "Accounts", value: (data.accounts ?? []).length },
    { label: "Transactions", value: data.transactions.length },
    { label: "Goals", value: data.goals.length },
    { label: "Bills", value: data.bills.length },
  ];

  return (
    <form className="modal-form profile-modal-form" onSubmit={submit}>
      <div className="profile-hero-banner">
        <div className="profile-avatar-stage">
          <div className="profile-photo-preview large">
            <AvatarDisplay name={fullName || profile.fullName} photoDataUrl={photoDataUrl} />
          </div>
          <label className="profile-avatar-badge" title={photoDataUrl ? "Change photo" : "Add photo"}>
            <Camera size={14} />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => void changePhoto(event)}
              aria-label="Upload profile photo"
              disabled={processingPhoto}
            />
          </label>
        </div>
        <div className="profile-hero-copy">
          <strong>{fullName.trim() || "Your name"}</strong>
          <span>{profile.email}</span>
          <div className="profile-hero-pills">
            <span className="profile-local-pill"><ShieldCheck size={12} /> Local workspace</span>
            {photoDataUrl && (
              <button
                type="button"
                className="plain-link remove-photo"
                onClick={() => { setPhotoDataUrl(""); setPhotoError(""); }}
              >
                Remove photo
              </button>
            )}
          </div>
          <small className="profile-photo-hint">
            {processingPhoto ? "Optimizing image…" : "JPG, PNG, or WebP · auto-resized to 256×256"}
          </small>
        </div>
      </div>

      {photoError && <p className="photo-error" role="alert">{photoError}</p>}

      <div className="profile-stats-strip">
        {stats.map((stat) => (
          <div key={stat.label}>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="form-grid">
        <label className="form-label full-field">
          <span>Full name</span>
          <input
            name="fullName"
            autoComplete="name"
            required
            maxLength={80}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Your name"
          />
        </label>
        <label className="form-label full-field">
          <span className="profile-locked-label">
            <span>Email address</span>
            <small><Lock size={11} /> Linked to workspace</small>
          </span>
          <input name="email" autoComplete="email" type="email" value={profile.email} readOnly className="input-readonly" />
        </label>
        <label className="form-label full-field">
          <span>Phone number <span className="optional">(optional)</span></span>
          <input
            name="phone"
            autoComplete="tel"
            type="tel"
            maxLength={30}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+91 98765 43210"
          />
        </label>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="profile-quick-links">
        <button type="button" className="plain-link" onClick={onOpenSettings}>
          <SlidersHorizontal size={13} /> Open settings
        </button>
        <button type="button" className="plain-link profile-logout-link" onClick={onLogout}>
          <LogOut size={13} /> Log out
        </button>
      </div>

      <div className="modal-actions">
        <button className="button button-outline" type="button" onClick={onCancel}>Cancel</button>
        <button className="button button-primary" type="submit" disabled={!isDirty || processingPhoto}>
          {isDirty ? "Save profile" : "Saved"}
        </button>
      </div>
    </form>
  );
}

type SettingsTab = "general" | "security" | "data";

export function UpgradedSettingsForm({
  settings, onSave, onCancel, onClearData, onExportBackup, onRestoreBackup, onChangePin, onUpdateSecurityQuestion, error,
}: {
  settings: UserSettings;
  onSave: (settings: UserSettings) => void;
  onCancel: () => void;
  onClearData: () => void;
  onExportBackup: () => void;
  onRestoreBackup: () => void;
  onChangePin: (currentPin: string, nextPin: string) => Promise<boolean>;
  onUpdateSecurityQuestion: (currentPin: string, question: string, answer: string) => Promise<boolean>;
  error: string;
}) {
  const [tab, setTab] = useState<SettingsTab>("general");
  const [draft, setDraft] = useState<UserSettings>(settings || defaultSettings);
  const [pinEditorOpen, setPinEditorOpen] = useState(false);
  const [showPins, setShowPins] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);

  const [hasRecovery, setHasRecovery] = useState(() => hasActiveAccountSecurityQuestion());
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryPin, setRecoveryPin] = useState("");
  const [recoveryQuestion, setRecoveryQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [recoveryAnswer, setRecoveryAnswer] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  const saveRecoveryQuestion = async () => {
    setRecoveryError("");
    if (!/^\d{4}$/.test(recoveryPin)) {
      setRecoveryError("Enter your current four-digit PIN.");
      return;
    }
    if (recoveryAnswer.trim().length < 2) {
      setRecoveryError("Enter an answer with at least 2 characters.");
      return;
    }
    setRecoveryBusy(true);
    try {
      if (!await onUpdateSecurityQuestion(recoveryPin, recoveryQuestion, recoveryAnswer)) {
        setRecoveryError("Your current PIN is incorrect.");
        return;
      }
      setHasRecovery(true);
      setRecoveryPin("");
      setRecoveryAnswer("");
      setRecoveryOpen(false);
    } catch (caught) {
      setRecoveryError(caught instanceof Error ? caught.message : "Could not save recovery question.");
    } finally {
      setRecoveryBusy(false);
    }
  };

  const storageBytes = useMemo(() => estimateFinoraStorageBytes(), [tab]);
  const storageLimitBytes = 5 * 1024 * 1024;
  const storagePercent = Math.min(100, Math.max(storageBytes > 0 ? 1 : 0, Math.round((storageBytes / storageLimitBytes) * 100)));

  const settingsDirty =
    draft.theme !== settings.theme
    || draft.billReminders !== settings.billReminders
    || draft.budgetAlerts !== settings.budgetAlerts;

  const updatePin = async () => {
    setPinError("");
    if (!/^\d{4}$/.test(currentPin)) {
      setPinError("Enter your current four-digit PIN.");
      return;
    }
    if (!/^\d{4}$/.test(nextPin)) {
      setPinError("Your new PIN must contain exactly four digits.");
      return;
    }
    if (nextPin !== confirmPin) {
      setPinError("The new PINs do not match.");
      return;
    }
    if (nextPin === currentPin) {
      setPinError("Choose a PIN different from your current one.");
      return;
    }

    setPinBusy(true);
    try {
      if (!await onChangePin(currentPin, nextPin)) {
        setPinError("Your current PIN is incorrect.");
        return;
      }
      setCurrentPin("");
      setNextPin("");
      setConfirmPin("");
      setShowPins(false);
      setPinEditorOpen(false);
    } catch (pinUpdateError) {
      setPinError(pinUpdateError instanceof Error ? pinUpdateError.message : "Could not update your PIN.");
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <form
      className="modal-form settings-form settings-modal-v2"
      onSubmit={(event) => {
        event.preventDefault();
        if (tab === "general" || settingsDirty) onSave(draft);
      }}
    >
      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        <button type="button" role="tab" aria-selected={tab === "general"} className={tab === "general" ? "selected" : ""} onClick={() => setTab("general")}>
          <Palette size={14} /> <span>General</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "security"} className={tab === "security" ? "selected" : ""} onClick={() => setTab("security")}>
          <ShieldCheck size={14} /> <span>Security</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "data"} className={tab === "data" ? "selected" : ""} onClick={() => setTab("data")}>
          <HardDrive size={14} /> <span>Data</span>
        </button>
      </div>

      {tab === "general" && (
        <div className="settings-tab-panel" role="tabpanel">
          <div className="settings-section">
            <strong className="settings-section-title">Appearance</strong>
            <div className="theme-picker-grid" role="radiogroup" aria-label="Color theme">
              {([
                { value: "light", label: "Light mode", desc: "Bright & crisp", icon: Sun },
                { value: "dark", label: "Dark mode", desc: "Easy on the eyes", icon: Moon },
              ] as const).map(({ value, label, desc, icon: Icon }) => {
                const selected = draft.theme === value;
                return (
                  <button
                    type="button"
                    key={value}
                    role="radio"
                    aria-checked={selected}
                    className={`theme-choice-card ${selected ? "is-selected" : ""}`}
                    onClick={() => setDraft({ ...draft, theme: value })}
                  >
                    <span className={`theme-mini-preview ${value}`} aria-hidden="true">
                      <i /><i /><i />
                    </span>
                    <span className="theme-choice-meta">
                      <b><Icon size={13} /> {label}</b>
                      <small>{desc}</small>
                    </span>
                    {selected && <span className="theme-choice-check"><Check size={13} /></span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="settings-section">
            <strong className="settings-section-title">In-app notifications</strong>
            <div className="settings-card-list">
              <label className="switch-row">
                <span className="switch-row-copy">
                  <span className="switch-row-icon"><BellRing size={16} /></span>
                  <span>
                    <b>Bill reminders</b>
                    <small>Alert for bills due within the next 7 days</small>
                  </span>
                </span>
                <span className="pill-switch">
                  <input
                    type="checkbox"
                    checked={draft.billReminders}
                    onChange={(event) => setDraft({ ...draft, billReminders: event.currentTarget.checked })}
                  />
                  <span className="pill-switch-track" aria-hidden="true" />
                </span>
              </label>

              <label className="switch-row">
                <span className="switch-row-copy">
                  <span className="switch-row-icon green"><Wallet size={16} /></span>
                  <span>
                    <b>Budget alerts</b>
                    <small>Alert at 75%, 90%, and 100% of a category limit</small>
                  </span>
                </span>
                <span className="pill-switch">
                  <input
                    type="checkbox"
                    checked={draft.budgetAlerts}
                    onChange={(event) => setDraft({ ...draft, budgetAlerts: event.currentTarget.checked })}
                  />
                  <span className="pill-switch-track" aria-hidden="true" />
                </span>
              </label>
            </div>
            <p className="settings-note">Saved in this browser. Finora does not send push or email notifications.</p>
          </div>
        </div>
      )}

      {tab === "security" && (
        <div className="settings-tab-panel" role="tabpanel">
          <div className="settings-box-card">
            <div className="settings-box-head">
              <span className="settings-box-icon"><KeyRound size={17} /></span>
              <div>
                <strong>4-digit workspace PIN</strong>
                <p>Change the PIN used to unlock this local account. Your current PIN is required.</p>
              </div>
            </div>
            <button
              className="button button-outline"
              type="button"
              onClick={() => { setPinEditorOpen(!pinEditorOpen); setPinError(""); }}
              aria-expanded={pinEditorOpen}
            >
              {pinEditorOpen ? "Cancel PIN change" : "Change 4-digit PIN"}
            </button>

            {pinEditorOpen && (
              <div className="settings-pin-fields" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}>
                <div className="pin-visibility-row">
                  <span>Enter 4 digits</span>
                  <button type="button" className="plain-link" onClick={() => setShowPins(!showPins)}>
                    {showPins ? <EyeOff size={13} /> : <Eye size={13} />} {showPins ? "Hide PIN" : "Show PIN"}
                  </button>
                </div>
                <label className="form-label">
                  <span>Current PIN</span>
                  <input
                    type={showPins ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="current-password"
                    maxLength={4}
                    placeholder="••••"
                    value={currentPin}
                    onChange={(event) => setCurrentPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))}
                  />
                </label>
                <div className="form-grid">
                  <label className="form-label">
                    <span>New PIN</span>
                    <input
                      type={showPins ? "text" : "password"}
                      inputMode="numeric"
                      autoComplete="new-password"
                      maxLength={4}
                      placeholder="••••"
                      value={nextPin}
                      onChange={(event) => setNextPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))}
                    />
                  </label>
                  <label className="form-label">
                    <span>Confirm new PIN</span>
                    <input
                      type={showPins ? "text" : "password"}
                      inputMode="numeric"
                      autoComplete="new-password"
                      maxLength={4}
                      placeholder="••••"
                      value={confirmPin}
                      onChange={(event) => setConfirmPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))}
                    />
                  </label>
                </div>
                {pinError && <p className="settings-pin-error" role="alert">{pinError}</p>}
                <button className="button button-primary" type="button" onClick={() => void updatePin()} disabled={pinBusy}>
                  {pinBusy ? "Updating…" : "Update PIN"}
                </button>
              </div>
            )}
          </div>

          <div className="settings-box-card">
            <div className="settings-box-head">
              <span className="settings-box-icon green"><ShieldCheck size={17} /></span>
              <div>
                <strong>
                  PIN recovery question{" "}
                  <span className={`recovery-status-pill ${hasRecovery ? "is-set" : ""}`}>
                    {hasRecovery ? "Set" : "Not set"}
                  </span>
                </strong>
                <p>Used to reset your PIN on the login screen if you ever forget it.</p>
              </div>
            </div>
            <button
              className="button button-outline"
              type="button"
              onClick={() => { setRecoveryOpen(!recoveryOpen); setRecoveryError(""); }}
              aria-expanded={recoveryOpen}
            >
              {recoveryOpen ? "Cancel" : hasRecovery ? "Update recovery question" : "Set recovery question"}
            </button>
            {recoveryOpen && (
              <div className="settings-pin-fields" onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}>
                <label className="form-label">
                  <span>Current PIN</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
                    maxLength={4}
                    placeholder="••••"
                    value={recoveryPin}
                    onChange={(event) => setRecoveryPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 4))}
                  />
                </label>
                <div className="form-label">
                  <span>Security question</span>
                  <CustomSelect
                    ariaLabel="Security question"
                    value={recoveryQuestion}
                    onChange={setRecoveryQuestion}
                    options={SECURITY_QUESTIONS.map((q) => ({ value: q, label: q }))}
                  />
                </div>
                <label className="form-label">
                  <span>Answer</span>
                  <input
                    maxLength={120}
                    value={recoveryAnswer}
                    onChange={(event) => setRecoveryAnswer(event.currentTarget.value)}
                    placeholder="Case-insensitive answer"
                  />
                </label>
                {recoveryError && <p className="settings-pin-error" role="alert">{recoveryError}</p>}
                <button className="button button-primary" type="button" onClick={() => void saveRecoveryQuestion()} disabled={recoveryBusy}>
                  {recoveryBusy ? "Saving…" : "Save recovery question"}
                </button>
              </div>
            )}
          </div>

          <div className="settings-privacy-card">
            <ShieldCheck size={17} />
            <div>
              <strong>Local-only security</strong>
              <p>Your PIN is stored as a salted PBKDF2 hash in this browser. Do not reuse a banking PIN or store sensitive credentials.</p>
            </div>
          </div>
        </div>
      )}

      {tab === "data" && (
        <div className="settings-tab-panel" role="tabpanel">
          <div className="settings-box-card">
            <div className="storage-meter-head">
              <strong>Browser storage used</strong>
              <span>{formatBytes(storageBytes)} <small>of ~5 MB</small></span>
            </div>
            <div className="progress-track storage-meter-track">
              <span style={{ width: `${storagePercent}%`, background: storagePercent >= 80 ? "#e76d75" : "#32a778" }} />
            </div>
            <small className="storage-meter-note">Includes all Finora workspaces, accounts, profile photos, and preferences saved in this browser.</small>
          </div>

          <div className="settings-box-card">
            <div className="settings-box-head">
              <span className="settings-box-icon green"><Download size={17} /></span>
              <div>
                <strong>Encrypted backup &amp; restore</strong>
                <p>Protected with AES-256-GCM using a passphrase you choose. Forgotten passphrases cannot be recovered.</p>
              </div>
            </div>
            <div className="settings-backup-actions full">
              <button className="button button-outline" type="button" onClick={onExportBackup}><Download size={14} /> Export backup</button>
              <button className="button button-outline" type="button" onClick={onRestoreBackup}><Upload size={14} /> Restore backup</button>
            </div>
          </div>

          <div className="settings-danger-card">
            <div>
              <strong>Danger zone</strong>
              <p>Permanently remove all accounts, transactions, budgets, goals, and bills from this browser. Your profile and preferences are kept.</p>
            </div>
            <button className="button button-danger-outline" type="button" onClick={onClearData}>
              <Trash2 size={14} /> Clear financial data
            </button>
          </div>
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="modal-actions">
        <button className="button button-outline" type="button" onClick={onCancel}>
          {settingsDirty ? "Discard changes" : tab === "general" ? "Cancel" : "Close"}
        </button>
        {(tab === "general" || settingsDirty) && (
          <button className="button button-primary" type="submit" disabled={!settingsDirty}>
            {settingsDirty ? "Save settings" : "Up to date"}
          </button>
        )}
      </div>
    </form>
  );
}
