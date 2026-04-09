import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createProjectContext, type ProjectContext } from "../../src/project/index.js";

describe("createProjectContext", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-integration-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("auto-detects static HTML project and creates adapter", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head><title>Home</title></head><body></body></html>`,
    );
    const ctx = await createProjectContext(tmpDir, "Test Site");
    expect(ctx).not.toBeNull();
    expect(ctx!.adapter.framework).toBe("html");
    expect(ctx!.detection.framework).toBe("html");
  });

  it("auto-detects Astro project and creates adapter", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "package.json"),
      JSON.stringify({ dependencies: { astro: "^5.7.0" } }),
    );
    fs.mkdirSync(path.join(tmpDir, "src", "pages"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "src", "pages", "index.astro"), "---\ntitle: Home\n---\n<h1>Home</h1>");
    const ctx = await createProjectContext(tmpDir, "Astro Site");
    expect(ctx).not.toBeNull();
    expect(ctx!.adapter.framework).toBe("astro");
  });

  it("returns null for undetectable projects", async () => {
    const ctx = await createProjectContext(tmpDir, "Empty");
    expect(ctx).toBeNull();
  });

  it("builds a context map string", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head><title>Home</title></head><body></body></html>`,
    );
    const ctx = await createProjectContext(tmpDir, "Test");
    expect(ctx!.contextMap).toContain("# Project: Test");
    expect(ctx!.contextMap).toContain("Framework: html");
  });

  it("provides fs tools in the tool list", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head><title>Home</title></head><body></body></html>`,
    );
    const ctx = await createProjectContext(tmpDir, "Test");
    const toolNames = ctx!.tools.map((t) => t.name);
    expect(toolNames).toContain("read_file");
    expect(toolNames).toContain("write_file");
    expect(toolNames).toContain("list_files");
    expect(toolNames).toContain("search_files");
    expect(toolNames).toContain("scan_project");
  });
});
