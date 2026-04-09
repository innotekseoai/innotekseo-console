// test/project/wordpress/local-file-client.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { LocalFileClient } from "../../../src/project/wordpress/local-file-client.js";

describe("LocalFileClient", () => {
  let tmpDir: string;
  let themeDir: string;
  let client: LocalFileClient;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-wp-local-"));
    themeDir = path.join(tmpDir, "wp-content", "themes", "mytheme");
    fs.mkdirSync(themeDir, { recursive: true });
    fs.writeFileSync(
      path.join(themeDir, "functions.php"),
      "<?php\n// Theme functions\n",
    );
    fs.writeFileSync(
      path.join(themeDir, "header.php"),
      "<!DOCTYPE html>\n<html>\n<head>\n</head>\n",
    );
    fs.mkdirSync(path.join(themeDir, "template-parts"), { recursive: true });
    fs.writeFileSync(
      path.join(themeDir, "template-parts", "hero.php"),
      "<section class=\"hero\"></section>",
    );
    client = new LocalFileClient(tmpDir, "mytheme");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("readFile", () => {
    it("reads theme file content", async () => {
      const content = await client.readFile("functions.php");
      expect(content).toBe("<?php\n// Theme functions\n");
    });

    it("reads nested theme file", async () => {
      const content = await client.readFile("template-parts/hero.php");
      expect(content).toContain("hero");
    });

    it("throws for non-existent file", async () => {
      await expect(client.readFile("nonexistent.php")).rejects.toThrow();
    });

    it("rejects path traversal attempts", async () => {
      await expect(client.readFile("../../wp-config.php")).rejects.toThrow(
        "Path traversal",
      );
    });
  });

  describe("writeFile", () => {
    it("writes content to theme file", async () => {
      await client.writeFile("functions.php", "<?php\n// Updated\n");
      const content = fs.readFileSync(
        path.join(themeDir, "functions.php"),
        "utf-8",
      );
      expect(content).toBe("<?php\n// Updated\n");
    });

    it("creates .bak backup before writing", async () => {
      const original = fs.readFileSync(
        path.join(themeDir, "functions.php"),
        "utf-8",
      );
      await client.writeFile("functions.php", "<?php\n// Changed\n");
      const backup = fs.readFileSync(
        path.join(themeDir, "functions.php.bak"),
        "utf-8",
      );
      expect(backup).toBe(original);
    });
  });

  describe("listFiles", () => {
    it("lists all PHP files in theme directory", async () => {
      const files = await client.listFiles();
      expect(files).toContain("functions.php");
      expect(files).toContain("header.php");
      expect(files).toContain("template-parts/hero.php");
    });

    it("excludes non-PHP files", async () => {
      fs.writeFileSync(path.join(themeDir, "readme.txt"), "test");
      const files = await client.listFiles("*.php");
      expect(files).not.toContain("readme.txt");
    });
  });

  describe("fileExists", () => {
    it("returns true for existing file", async () => {
      expect(await client.fileExists("functions.php")).toBe(true);
    });

    it("returns false for non-existent file", async () => {
      expect(await client.fileExists("nope.php")).toBe(false);
    });
  });

  describe("themePath", () => {
    it("returns absolute path to theme directory", () => {
      expect(client.themePath).toBe(themeDir);
    });
  });
});
