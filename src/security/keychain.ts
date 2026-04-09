import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { eq } from "drizzle-orm";
import { apiKeys } from "../store/schema.js";
import { createGlobalDb, type GlobalDb } from "../store/db.js";

const KEYS_DIR = path.join(os.homedir(), ".innotekseo");
const LEGACY_KEYS_FILE = path.join(KEYS_DIR, "keys.enc");

/** Derive a machine-local encryption key for API key values. */
function deriveKey(): Buffer {
  const machineId = `${os.hostname()}-${os.userInfo().username}-innotekseo-webconsole`;
  return crypto.scryptSync(machineId, "innotekseo-salt", 32);
}

function encrypt(text: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("hex"), tag.toString("hex"), encrypted.toString("hex")].join(":");
}

function decrypt(data: string): string {
  const [ivHex, tagHex, encHex] = data.split(":");
  if (!ivHex || !tagHex || !encHex) throw new Error("Invalid encrypted data");
  const key = deriveKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return decipher.update(encHex, "hex", "utf8") + decipher.final("utf8");
}

/**
 * Secure API key storage backed by the global SQLite database.
 * Keys are AES-256-GCM encrypted with a machine-local derived key.
 * On first use, migrates any keys from the legacy keys.enc file.
 */
export class Keychain {
  private db: GlobalDb;
  private migrated = false;

  constructor(db?: GlobalDb) {
    this.db = db ?? createGlobalDb(KEYS_DIR);
  }

  /** Migrate legacy keys.enc into the database (once per instance). */
  private migrateLegacy(): void {
    if (this.migrated) return;
    this.migrated = true;
    try {
      if (!fs.existsSync(LEGACY_KEYS_FILE)) return;
      const raw = fs.readFileSync(LEGACY_KEYS_FILE, "utf8");
      const store = JSON.parse(decrypt(raw)) as Record<string, string>;
      for (const [provider, apiKey] of Object.entries(store)) {
        const existing = this.db.select().from(apiKeys).where(eq(apiKeys.provider, provider)).all();
        if (existing.length === 0) {
          this.db.insert(apiKeys).values({
            provider,
            encryptedKey: encrypt(apiKey),
            updatedAt: Date.now(),
          }).run();
        }
      }
      // Remove legacy file after successful migration
      fs.unlinkSync(LEGACY_KEYS_FILE);
    } catch {
      // Legacy file unreadable (wrong machine, corrupted) — skip silently
    }
  }

  async setApiKey(provider: string, apiKey: string): Promise<void> {
    this.migrateLegacy();
    const now = Date.now();
    const existing = this.db.select().from(apiKeys).where(eq(apiKeys.provider, provider)).all();
    if (existing.length > 0) {
      this.db.update(apiKeys)
        .set({ encryptedKey: encrypt(apiKey), updatedAt: now })
        .where(eq(apiKeys.provider, provider))
        .run();
    } else {
      this.db.insert(apiKeys).values({
        provider,
        encryptedKey: encrypt(apiKey),
        updatedAt: now,
      }).run();
    }
  }

  async getApiKey(provider: string): Promise<string | null> {
    this.migrateLegacy();
    const rows = this.db.select().from(apiKeys).where(eq(apiKeys.provider, provider)).all();
    if (rows.length === 0) return null;
    try {
      return decrypt(rows[0]!.encryptedKey);
    } catch {
      return null;
    }
  }

  async deleteApiKey(provider: string): Promise<boolean> {
    this.migrateLegacy();
    const rows = this.db.select().from(apiKeys).where(eq(apiKeys.provider, provider)).all();
    if (rows.length === 0) return false;
    this.db.delete(apiKeys).where(eq(apiKeys.provider, provider)).run();
    return true;
  }

  async hasApiKey(provider: string): Promise<boolean> {
    const key = await this.getApiKey(provider);
    return key !== null;
  }

  async listStoredProviders(): Promise<string[]> {
    this.migrateLegacy();
    const rows = this.db.select({ provider: apiKeys.provider }).from(apiKeys).all();
    return rows.map((r) => r.provider);
  }
}
