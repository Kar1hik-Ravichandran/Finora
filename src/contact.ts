export type ContactMessage = {
  name: string;
  email: string;
  topic: string;
  message: string;
  diagnostics?: string;
  sentAt?: Date;
};

export const CONTACT_EMAIL = "kar1hik.ravichandran@gmail.com";
const APP_VERSION = "1.0";
const MAX_SUBJECT_SNIPPET = 56;

function normalizeNewlines(value: string) {
  return value.replace(/\r\n|\r|\n/g, "\r\n");
}

function buildSubjectSnippet(message?: string) {
  if (!message) return "";
  const firstLine = message
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .find(Boolean) ?? "";
  if (!firstLine) return "";
  if (firstLine.length <= MAX_SUBJECT_SNIPPET) return firstLine;
  const sliced = firstLine.slice(0, MAX_SUBJECT_SNIPPET - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  const cleanCut = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${cleanCut.trimEnd()}…`;
}

function formatTemplateDate(date: Date) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
}

export function formatContactSubject(topic: string, message?: string) {
  const cleanTopic = topic.trim() || "Message";
  const snippet = buildSubjectSnippet(message);
  return snippet ? `[Finora · ${cleanTopic}] ${snippet}` : `[Finora · ${cleanTopic}]`;
}

export function formatContactBody({ name, email, topic, message, diagnostics, sentAt }: ContactMessage) {
  const cleanName = name.trim();
  const cleanEmail = email.trim();
  const cleanTopic = topic.trim() || "Message";
  const cleanMessage = normalizeNewlines(message.trim());

  const lines = [
    "Hi Karthik,",
    "",
    cleanMessage,
    "",
    "---",
    "Message details",
    `• Topic: ${cleanTopic}`,
    `• From: ${cleanName} <${cleanEmail}>`,
    ...(sentAt ? [`• Date: ${formatTemplateDate(sentAt)}`] : []),
  ];

  if (diagnostics?.trim()) {
    lines.push("", "App & device info (no financial data)");
    for (const line of normalizeNewlines(diagnostics.trim()).split("\r\n")) {
      if (line.trim()) lines.push(`• ${line.trim()}`);
    }
  }

  lines.push(
    "",
    "Best regards,",
    cleanName,
    cleanEmail,
  );
  return lines.join("\r\n");
}

export function createContactMailto(contact: ContactMessage) {
  const subject = formatContactSubject(contact.topic, contact.message);
  const body = formatContactBody(contact);
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function createGmailComposeUrl(contact: ContactMessage) {
  const subject = formatContactSubject(contact.topic, contact.message);
  const body = formatContactBody(contact);
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONTACT_EMAIL)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function formatContactPlainText(contact: ContactMessage) {
  return [
    `To: ${CONTACT_EMAIL}`,
    `Subject: ${formatContactSubject(contact.topic, contact.message)}`,
    "",
    formatContactBody(contact),
  ].join("\r\n");
}

function detectBrowser(ua: string) {
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return "Safari";
  return "Browser";
}

function detectPlatform(ua: string) {
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Web";
}

export function getBasicDiagnostics(theme: "light" | "dark") {
  if (typeof window === "undefined") return "";
  const ua = navigator.userAgent || "";
  const isStandalone = window.matchMedia?.("(display-mode: standalone)").matches
    || Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const online = navigator.onLine ? "Online" : "Offline";
  return [
    `App: Finora v${APP_VERSION}`,
    `Platform: ${detectPlatform(ua)} (${detectBrowser(ua)})`,
    `Display mode: ${isStandalone ? "Installed app (standalone)" : "Browser tab"}`,
    `Viewport: ${viewport}`,
    `Theme: ${theme}`,
    `Status: ${online}`,
  ].join("\r\n");
}
