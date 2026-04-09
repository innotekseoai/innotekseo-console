import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createGlobalDb, createProjectDb } from "../../src/store/db.js";
import { projects, llmConfigs } from "../../src/store/schema.js";
import { eq } from "drizzle-orm";

describe("Database Layer", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-test-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("Global DB", () => {
    it("creates console.db and initializes tables", () => {
      const db = createGlobalDb(tmpDir);
      const dbPath = path.join(tmpDir, "console.db");
      expect(fs.existsSync(dbPath)).toBe(true);

      db.insert(projects).values({
        id: "proj-1",
        name: "My Site",
        directory: "/home/user/mysite",
        framework: "html",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }).run();

      const rows = db.select().from(projects).where(eq(projects.id, "proj-1")).all();
      expect(rows).toHaveLength(1);
      expect(rows[0]!.name).toBe("My Site");
    });

    it("stores LLM configs", () => {
      const db = createGlobalDb(tmpDir);

      db.insert(llmConfigs).values({
        id: "llm-1",
        provider: "gemini",
        model: "gemini-2.5-flash",
        isDefault: 1,
      }).run();

      const rows = db.select().from(llmConfigs).all();
      expect(rows).toHaveLength(1);
      expect(rows[0]!.provider).toBe("gemini");
      expect(rows[0]!.isDefault).toBe(1);
    });
  });

  describe("Project DB", () => {
    it("creates project.db and initializes tables", () => {
      const projDir = path.join(tmpDir, ".innotekseo");
      fs.mkdirSync(projDir, { recursive: true });
      const db = createProjectDb(projDir);
      const dbPath = path.join(projDir, "project.db");
      expect(fs.existsSync(dbPath)).toBe(true);
    });
  });
});
