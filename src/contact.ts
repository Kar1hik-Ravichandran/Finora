export type ContactMessage = {
  name: string;
  email: string;
  topic: string;
  message: string;
};

const CONTACT_EMAIL = "kar1hik.ravichandran@gmail.com";

export function createContactMailto({ name, email, topic, message }: ContactMessage) {
  const subject = `[Finora] ${topic}`;
  const body = [
    "Hello Finora,",
    "",
    message,
    "",
    "---",
    `Name: ${name}`,
    `Reply email: ${email}`,
  ].join("\r\n");
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
