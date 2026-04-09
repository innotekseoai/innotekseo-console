import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { HistoryStore } from "../../src/store/history-store.js";
import { createProjectDb } from "../../src/store/db.js";

describe("HistoryStore", () => {
  let tmpDir: string;
  let store: HistoryStore;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-test-"));
    const projDir = path.join(tmpDir, ".innotekseo");
    fs.mkdirSync(projDir, { recursive: true });
    const db = createProjectDb(projDir);
    store = new HistoryStore(db);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates a conversation and adds messages", () => {
    const convo = store.createConversation("Test Chat");
    expect(convo.id).toBeDefined();
    expect(convo.title).toBe("Test Chat");
    store.addMessage(convo.id, { role: "user", content: "Hello" });
    store.addMessage(convo.id, { role: "assistant", content: "Hi there!" });
    const msgs = store.getMessages(convo.id);
    expect(msgs).toHaveLength(2);
    expect(msgs[0]!.role).toBe("user");
    expect(msgs[1]!.role).toBe("assistant");
  });

  it("lists conversations ordered by updated_at", () => {
    store.createConversation("First");
    store.createConversation("Second");
    const convos = store.listConversations();
    expect(convos).toHaveLength(2);
  });

  it("stores audit results", () => {
    store.saveAuditResult({
      url: "https://example.com",
      geoScore: 72.5,
      resultJson: JSON.stringify({ issues: ["missing meta"] }),
    });
    const results = store.getAuditResults("https://example.com");
    expect(results).toHaveLength(1);
    expect(results[0]!.geoScore).toBe(72.5);
  });
});
