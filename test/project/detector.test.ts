import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { detectFramework, type DetectionResult } from "../../src/project/detector.js";

describe("detectFramework", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-detect-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("detects Astro from package.json dependencies", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "package.json"),
      JSON.stringify({ dependencies: { astro: "^5.7.0" } }),
    );
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("astro");
    expect(result.confidence).toBeGreaterThanOrEqual(0.9);
    expect(result.version).toBe("^5.7.0");
  });

  it("detects Astro from devDependencies", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "package.json"),
      JSON.stringify({ devDependencies: { astro: "^4.0.0" } }),
    );
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("astro");
  });

  it("detects Next.js from package.json dependencies", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "package.json"),
      JSON.stringify({ dependencies: { next: "^14.0.0" } }),
    );
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("nextjs");
    expect(result.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it("detects Astro from astro.config.mjs marker file", async () => {
    fs.writeFileSync(path.join(tmpDir, "astro.config.mjs"), "export default {};");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("astro");
    expect(result.confidence).toBeGreaterThanOrEqual(0.7);
  });

  it("detects Next.js from next.config.js marker file", async () => {
    fs.writeFileSync(path.join(tmpDir, "next.config.js"), "module.exports = {};");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("nextjs");
    expect(result.confidence).toBeGreaterThanOrEqual(0.7);
  });

  it("detects WordPress from wp-config.php", async () => {
    fs.writeFileSync(path.join(tmpDir, "wp-config.php"), "<?php");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("wordpress");
    expect(result.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it("detects static HTML from .html files in root", async () => {
    fs.writeFileSync(path.join(tmpDir, "index.html"), "<html></html>");
    fs.writeFileSync(path.join(tmpDir, "about.html"), "<html></html>");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("html");
    expect(result.confidence).toBeGreaterThanOrEqual(0.6);
  });

  it("returns null framework for empty directory", async () => {
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBeNull();
    expect(result.confidence).toBe(0);
  });

  it("prefers package.json detection over marker files", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "package.json"),
      JSON.stringify({ dependencies: { astro: "^5.0.0" } }),
    );
    fs.writeFileSync(path.join(tmpDir, "next.config.js"), "module.exports = {};");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("astro");
  });

  it("detects astro.config.ts variant", async () => {
    fs.writeFileSync(path.join(tmpDir, "astro.config.ts"), "export default {};");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("astro");
  });

  it("detects next.config.mjs variant", async () => {
    fs.writeFileSync(path.join(tmpDir, "next.config.mjs"), "export default {};");
    const result = await detectFramework(tmpDir);
    expect(result.framework).toBe("nextjs");
  });
});
