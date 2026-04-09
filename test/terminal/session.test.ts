import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TerminalSession } from "../../src/terminal/session.js";
import { createGlobalDb } from "../../src/store/db.js";

describe("TerminalSession", () => {
  let tmpDir: string;
  let globalDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "term-sess-"));
    globalDir = fs.mkdtempSync(path.join(os.tmpdir(), "term-global-"));
    fs.writeFileSync(path.join(tmpDir, "index.html"), "<html><head><title>Test</title></head><body></body></html>");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(globalDir, { recursive: true, force: true });
  });

  it("initializes with project context", async () => {
    const globalDb = createGlobalDb(globalDir);
    const session = new TerminalSession(tmpDir, globalDb);
    await session.init();

    expect(session.getFramework()).toBe("html");
    expect(session.getToolCount()).toBeGreaterThan(0);
    expect(session.getCommandCount()).toBeGreaterThan(0);
  });

  it("returns null agent when no LLM key is set", async () => {
    const globalDb = createGlobalDb(globalDir);
    const session = new TerminalSession(tmpDir, globalDb);
    await session.init();

    expect(session.hasAgent()).toBe(false);
  });

  describe("loadContextFiles", () => {
    it("loads project INNOTEKSEO.md", async () => {
      const globalDb = createGlobalDb(globalDir);
      const session = new TerminalSession(tmpDir, globalDb);
      await session.init();
      fs.mkdirSync(path.join(tmpDir, ".innotekseo"), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, ".innotekseo", "INNOTEKSEO.md"), "Use British English.");
      const files = session.readContextFiles();
      expect(files.some((f) => f.content.includes("Use British English"))).toBe(true);
    });

    it("loads seo.md skill file", async () => {
      const globalDb = createGlobalDb(globalDir);
      const session = new TerminalSession(tmpDir, globalDb);
      await session.init();
      fs.writeFileSync(path.join(tmpDir, "seo.md"), "# SEO Rules\nEntity clarity target: 9/10");
      const files = session.readContextFiles();
      expect(files.some((f) => f.label === "SEO & GEO Skills (seo.md)")).toBe(true);
    });

    it("returns empty array when no context files exist", async () => {
      const globalDb = createGlobalDb(globalDir);
      const session = new TerminalSession(tmpDir, globalDb);
      await session.init();
      const files = session.readContextFiles();
      expect(files).toEqual([]);
    });
  });
});
