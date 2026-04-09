import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Keychain } from "../../src/security/keychain.js";
import { createGlobalDb } from "../../src/store/db.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("Keychain", () => {
  let keychain: Keychain;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "keychain-test-"));
    const db = createGlobalDb(tmpDir);
    keychain = new Keychain(db);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("stores and retrieves an API key", async () => {
    await keychain.setApiKey("gemini", "my-api-key-123");
    const key = await keychain.getApiKey("gemini");
    expect(key).toBe("my-api-key-123");
  });

  it("returns null for missing key", async () => {
    const key = await keychain.getApiKey("openai");
    expect(key).toBeNull();
  });

  it("overwrites an existing key", async () => {
    await keychain.setApiKey("gemini", "old-key");
    await keychain.setApiKey("gemini", "new-key");
    const key = await keychain.getApiKey("gemini");
    expect(key).toBe("new-key");
  });

  it("deletes an API key", async () => {
    await keychain.setApiKey("gemini", "key-to-delete");
    const result = await keychain.deleteApiKey("gemini");
    expect(result).toBe(true);
    expect(await keychain.getApiKey("gemini")).toBeNull();
  });

  it("returns false when deleting a non-existent key", async () => {
    const result = await keychain.deleteApiKey("nonexistent");
    expect(result).toBe(false);
  });

  it("lists all stored providers", async () => {
    await keychain.setApiKey("gemini", "key-1");
    await keychain.setApiKey("anthropic", "key-2");
    const providers = await keychain.listStoredProviders();
    expect(providers.sort()).toEqual(["anthropic", "gemini"]);
  });

  it("checks if a key exists", async () => {
    await keychain.setApiKey("gemini", "some-key");
    expect(await keychain.hasApiKey("gemini")).toBe(true);
  });

  it("returns false when key does not exist", async () => {
    expect(await keychain.hasApiKey("openai")).toBe(false);
  });
});
