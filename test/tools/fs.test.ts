import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createFsTools } from "../../src/tools/fs.js";
import { Sandbox } from "../../src/security/sandbox.js";
import { ToolRegistry } from "../../src/tools/registry.js";

describe("File System Tools", () => {
  let tmpDir: string;
  let registry: ToolRegistry;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-fs-"));
    const sandbox = new Sandbox(tmpDir);
    registry = new ToolRegistry();
    const tools = createFsTools(sandbox);
    for (const tool of tools) {
      registry.register(tool);
    }
    // Set up test files
    fs.writeFileSync(path.join(tmpDir, "index.html"), "<h1>Home</h1>");
    fs.writeFileSync(path.join(tmpDir, "about.html"), "<h1>About</h1>");
    fs.mkdirSync(path.join(tmpDir, "blog"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "blog", "post.md"), "# Post");
    fs.writeFileSync(path.join(tmpDir, "style.css"), "body {}");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("read_file", () => {
    it("is registered", () => {
      expect(registry.has("read_file")).toBe(true);
    });

    it("reads a file within sandbox", async () => {
      const result = await registry.execute("read_file", { path: path.join(tmpDir, "index.html") });
      expect(result.isError).toBe(false);
      expect(result.result).toBe("<h1>Home</h1>");
    });

    it("rejects paths outside sandbox", async () => {
      const result = await registry.execute("read_file", { path: "/etc/passwd" });
      expect(result.isError).toBe(true);
    });

    it("rejects blocked file patterns", async () => {
      fs.writeFileSync(path.join(tmpDir, ".env"), "SECRET=abc");
      const result = await registry.execute("read_file", { path: path.join(tmpDir, ".env") });
      expect(result.isError).toBe(true);
    });
  });

  describe("write_file", () => {
    it("is registered", () => {
      expect(registry.has("write_file")).toBe(true);
    });

    it("writes a new file within sandbox", async () => {
      const filePath = path.join(tmpDir, "new.html");
      const result = await registry.execute("write_file", { path: filePath, content: "<p>New</p>" });
      expect(result.isError).toBe(false);
      expect(fs.readFileSync(filePath, "utf-8")).toBe("<p>New</p>\n");
    });

    it("creates parent directories", async () => {
      const filePath = path.join(tmpDir, "sub", "dir", "file.html");
      const result = await registry.execute("write_file", { path: filePath, content: "hi" });
      expect(result.isError).toBe(false);
      expect(fs.existsSync(filePath)).toBe(true);
    });

    it("rejects paths outside sandbox", async () => {
      const result = await registry.execute("write_file", { path: "/tmp/evil.txt", content: "x" });
      expect(result.isError).toBe(true);
    });
  });

  describe("edit_file", () => {
    it("is registered", () => {
      expect(registry.has("edit_file")).toBe(true);
    });

    it("replaces exact text match", async () => {
      const filePath = path.join(tmpDir, "index.html");
      const result = await registry.execute("edit_file", {
        path: filePath,
        old_text: "<h1>Home</h1>",
        new_text: "<h1>Welcome Home</h1>",
      });
      expect(result.isError).toBe(false);
      expect(fs.readFileSync(filePath, "utf-8")).toContain("<h1>Welcome Home</h1>");
    });

    it("errors when old_text not found", async () => {
      const filePath = path.join(tmpDir, "index.html");
      const result = await registry.execute("edit_file", {
        path: filePath,
        old_text: "this text does not exist",
        new_text: "replacement",
      });
      expect(result.isError).toBe(true);
      expect(String(result.result)).toContain("old_text not found");
    });

    it("errors when old_text matches multiple times", async () => {
      const filePath = path.join(tmpDir, "dup.html");
      fs.writeFileSync(filePath, "<p>hello</p>\n<p>hello</p>");
      const result = await registry.execute("edit_file", {
        path: filePath,
        old_text: "<p>hello</p>",
        new_text: "<p>world</p>",
      });
      expect(result.isError).toBe(true);
      expect(String(result.result)).toContain("found 2 times");
    });

    it("errors on non-existent file", async () => {
      const result = await registry.execute("edit_file", {
        path: path.join(tmpDir, "nope.html"),
        old_text: "x",
        new_text: "y",
      });
      expect(result.isError).toBe(true);
    });

    it("rejects escaped apostrophes in new_text (validation before write)", async () => {
      const filePath = path.join(tmpDir, "index.html");
      const result = await registry.execute("edit_file", {
        path: filePath,
        old_text: "<h1>Home</h1>",
        new_text: "<h1>It\\'s Home</h1>",
      });
      // Now validates before write and rejects with error
      expect(result.isError).toBe(true);
      expect(String(result.result)).toContain("rejected");
    });
  });

  describe("write_file content loss protection", () => {
    it("blocks writes that delete >20% of an existing file", async () => {
      const filePath = path.join(tmpDir, "big.html");
      // Create a 100-line file
      const lines = Array.from({ length: 100 }, (_, i) => `<p>Line ${i}</p>`);
      fs.writeFileSync(filePath, lines.join("\n"));
      // Try to overwrite with a much smaller file
      const result = await registry.execute("write_file", {
        path: filePath,
        content: "<p>Tiny</p>",
      });
      expect(result.isError).toBe(true);
      expect(String(result.result)).toContain("BLOCKED");
    });
  });

  describe("list_files", () => {
    it("is registered", () => {
      expect(registry.has("list_files")).toBe(true);
    });

    it("lists files in a directory", async () => {
      const result = await registry.execute("list_files", { path: tmpDir });
      expect(result.isError).toBe(false);
      const files = result.result as string[];
      expect(files).toContain("index.html");
      expect(files).toContain("about.html");
      expect(files).toContain("blog");
    });

    it("lists files with glob pattern", async () => {
      const result = await registry.execute("list_files", { path: tmpDir, pattern: "*.html" });
      expect(result.isError).toBe(false);
      const files = result.result as string[];
      expect(files).toContain("index.html");
      expect(files).toContain("about.html");
      expect(files).not.toContain("style.css");
    });

    it("rejects paths outside sandbox", async () => {
      const result = await registry.execute("list_files", { path: "/etc" });
      expect(result.isError).toBe(true);
    });
  });

  describe("search_files", () => {
    it("is registered", () => {
      expect(registry.has("search_files")).toBe(true);
    });

    it("searches file contents for a pattern", async () => {
      const result = await registry.execute("search_files", { path: tmpDir, pattern: "Home" });
      expect(result.isError).toBe(false);
      const matches = result.result as Array<{ file: string; line: number; text: string }>;
      expect(matches.length).toBeGreaterThanOrEqual(1);
      expect(matches[0]!.file).toContain("index.html");
    });

    it("searches with file extension filter", async () => {
      const result = await registry.execute("search_files", {
        path: tmpDir,
        pattern: "body",
        glob: "*.css",
      });
      expect(result.isError).toBe(false);
      const matches = result.result as Array<{ file: string; line: number; text: string }>;
      expect(matches.length).toBe(1);
      expect(matches[0]!.file).toContain("style.css");
    });

    it("returns empty array for no matches", async () => {
      const result = await registry.execute("search_files", { path: tmpDir, pattern: "nonexistent_xyz" });
      expect(result.isError).toBe(false);
      expect(result.result).toEqual([]);
    });
  });
});
