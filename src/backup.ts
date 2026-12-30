import type { BackupContents } from "./types";
import { isFinanceData, isProfile, isRecord, isSettings, isText } from "./validation";

const FORMAT = "finora-encrypted-backup";
const VERSION = 1;
const KDF = "PBKDF2-SHA-256";
const CIPHER = "AES-256-GCM";
const ITERATIONS = 310_000;
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 1_000_000;
const MAX_CIPHERTEXT_BYTES = 25 * 1024 * 1024;
const MAX_BACKUP_FILE_BYTES = 36 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type BackupEnvelope = {
  format: typeof FORMAT;
  version: typeof VERSION;
  kdf: typeof KDF;
  iterations: number;
  cipher: typeof CIPHER;
  salt: string;
  iv: string;
  ciphertext: string;
};

type DecodedEnvelope = {
  envelope: BackupEnvelope;
  salt: Uint8Array;
  iv: Uint8Array;
  ciphertext: Uint8Array;
};

export function validateBackupPassphrase(passphrase: string): string | null {
  if (passphrase.length < 12) return "Use a passphrase with at least 12 characters.";
  if (passphrase.length > 128) return "Use a passphrase with 128 characters or fewer.";
  if (/^(.)\1+$/.test(passphrase)) return "Avoid repeating the same character for your backup passphrase.";
  return null;
}

function isBackupContents(value: unknown): value is BackupContents {
  return isRecord(value) && isFinanceData(value.financeData) &&
    isProfile(value.profile) && isSettings(value.settings) &&
    Array.isArray(value.readNotificationIds) &&
    value.readNotificationIds.every((id: unknown) => isText(id) && id.length <= 500);
}

function cryptoApi(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure encryption is unavailable in this browser. Use an up-to-date browser over HTTPS.");
  }
  return globalThis.crypto;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function validateEnvelope(value: unknown): DecodedEnvelope {
  if (!isRecord(value) || value.format !== FORMAT || value.version !== VERSION ||
      value.kdf !== KDF || value.cipher !== CIPHER ||
      typeof value.iterations !== "number" || !Number.isInteger(value.iterations) ||
      value.iterations < MIN_ITERATIONS || value.iterations > MAX_ITERATIONS ||
      !isText(value.salt) || !isText(value.iv) || !isText(value.ciphertext)) {
    throw new Error("This file is not a supported Finora encrypted backup.");
  }
  try {
    const salt = fromBase64(value.salt);
    const iv = fromBase64(value.iv);
    const ciphertext = fromBase64(value.ciphertext);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16 ||
        ciphertext.length > MAX_CIPHERTEXT_BYTES) {
      throw new Error("Invalid encrypted data size.");
    }
    return { envelope: value as BackupEnvelope, salt, iv, ciphertext };
  } catch {
    throw new Error("This backup file is damaged or has an invalid format.");
  }
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const crypto = cryptoApi();
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptBackup(contents: BackupContents, passphrase: string): Promise<string> {
  const crypto = cryptoApi();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const additionalData = encoder.encode(`${FORMAT}:${VERSION}`);
  const plaintext = encoder.encode(JSON.stringify({ version: VERSION, contents }));
  if (plaintext.byteLength + 16 > MAX_CIPHERTEXT_BYTES) {
    throw new Error("This data is too large to fit in a Finora backup file.");
  }
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key,
    plaintext,
  );
  const envelope: BackupEnvelope = {
    format: FORMAT,
    version: VERSION,
    kdf: KDF,
    iterations: ITERATIONS,
    cipher: CIPHER,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackup(fileContents: string, passphrase: string): Promise<BackupContents> {
  if (encoder.encode(fileContents).byteLength > MAX_BACKUP_FILE_BYTES) {
    throw new Error("This backup file is too large to restore.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fileContents);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  const { envelope, salt, iv, ciphertext } = validateEnvelope(parsed);
  const crypto = cryptoApi();
  const key = await deriveKey(passphrase, salt, envelope.iterations);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(`${FORMAT}:${VERSION}`) },
      key,
      ciphertext,
    );
  } catch {
    throw new Error("Unable to decrypt this backup. Check the passphrase and make sure the file is unchanged.");
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(decoder.decode(plaintext));
  } catch {
    throw new Error("The decrypted backup contents are invalid.");
  }
  if (!isRecord(decoded) || decoded.version !== VERSION || !isBackupContents(decoded.contents)) {
    throw new Error("The decrypted backup contents are incomplete or unsupported.");
  }
  return decoded.contents;
}
