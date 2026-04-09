import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { buildContextMap } from "../../src/project/context-map.js";
import { StaticHtmlAdapter } from "../../src/project/html-adapter.js";

describe("buildContextMap", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-ctx-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("builds a context map string for a static HTML project", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head>
        <title>Home</title>
        <meta name="description" content="Welcome">
        <script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script>
      </head><body></body></html>`,
    );
    fs.writeFileSync(
      path.join(tmpDir, "about.html"),
      `<!DOCTYPE html><html><head><title>About</title></head><body></body></html>`,
    );

    const adapter = new StaticHtmlAdapter(tmpDir);
    const result = await buildContextMap("My Site", adapter);

    expect(result).toContain("# Project: My Site");
    expect(result).toContain("Framework: html (static)");
    expect(result).toContain("Pages: 2");
    expect(result).toContain("index.html");
    expect(result).toContain('title: "Home"');
    expect(result).toContain('desc: "Welcome"');
    expect(result).toContain("schema: Organization");
    expect(result).toContain("about.html");
    expect(result).toContain("issues: missing meta description");
  });

  it("includes blog post count when present", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head><title>Home</title></head><body></body></html>`,
    );
    const adapter = new StaticHtmlAdapter(tmpDir);
    const result = await buildContextMap("Blog Site", adapter);
    expect(result).toContain("Blog posts: 0");
  });

  it("includes content dir path", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head><title>Home</title></head><body></body></html>`,
    );
    const adapter = new StaticHtmlAdapter(tmpDir);
    const result = await buildContextMap("Test", adapter);
    expect(result).toContain("Content dir:");
  });

  it("truncates page list if over 50 pages", async () => {
    for (let i = 0; i < 60; i++) {
      fs.writeFileSync(
        path.join(tmpDir, `page-${i}.html`),
        `<!DOCTYPE html><html><head><title>Page ${i}</title></head><body></body></html>`,
      );
    }
    const adapter = new StaticHtmlAdapter(tmpDir);
    const result = await buildContextMap("Big Site", adapter);
    expect(result).toContain("... and 10 more pages");
  });

  it("returns a string under 4000 characters for reasonable projects", async () => {
    for (let i = 0; i < 10; i++) {
      fs.writeFileSync(
        path.join(tmpDir, `page-${i}.html`),
        `<!DOCTYPE html><html><head><title>Page ${i}</title><meta name="description" content="Description ${i}"></head><body></body></html>`,
      );
    }
    const adapter = new StaticHtmlAdapter(tmpDir);
    const result = await buildContextMap("Test", adapter);
    expect(result.length).toBeLessThan(4000);
  });
});
