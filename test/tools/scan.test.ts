import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createScanTool } from "../../src/tools/scan.js";
import { StaticHtmlAdapter } from "../../src/project/html-adapter.js";
import { ToolRegistry } from "../../src/tools/registry.js";
import { createProjectDb, type ProjectDb } from "../../src/store/db.js";

describe("scan_project tool", () => {
  let tmpDir: string;
  let dbDir: string;
  let db: ProjectDb;
  let registry: ToolRegistry;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-scan-"));
    dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-scan-db-"));
    db = createProjectDb(dbDir);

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
    const tool = createScanTool(adapter, db);
    registry = new ToolRegistry();
    registry.register(tool);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(dbDir, { recursive: true, force: true });
  });

  it("is registered as scan_project", () => {
    expect(registry.has("scan_project")).toBe(true);
  });

  it("scans project and returns summary", async () => {
    const result = await registry.execute("scan_project", {});
    expect(result.isError).toBe(false);
    const summary = result.result as string;
    expect(summary).toContain("2 pages");
    expect(summary).toContain("0 blog posts");
    expect(summary).toContain("issues");
  });

  it("populates content_inventory table", async () => {
    await registry.execute("scan_project", {});
    const rows = db.select().from(
      (await import("../../src/store/schema.js")).contentInventory,
    ).all();
    expect(rows).toHaveLength(2);

    const index = rows.find((r) => r.path === "index.html");
    expect(index?.title).toBe("Home");
    expect(index?.description).toBe("Welcome");
    expect(index?.hasSchema).toBe(1);

    const about = rows.find((r) => r.path === "about.html");
    expect(about?.title).toBe("About");
    expect(about?.hasSchema).toBe(0);
  });

  it("updates existing rows on re-scan", async () => {
    await registry.execute("scan_project", {});

    // Modify a file
    fs.writeFileSync(
      path.join(tmpDir, "index.html"),
      `<!DOCTYPE html><html><head><title>Updated Home</title><meta name="description" content="New desc"></head><body></body></html>`,
    );

    // Re-create adapter (picks up file changes) and re-scan
    const adapter = new StaticHtmlAdapter(tmpDir);
    const tool = createScanTool(adapter, db);
    const newRegistry = new ToolRegistry();
    newRegistry.register(tool);
    await newRegistry.execute("scan_project", {});

    const rows = db.select().from(
      (await import("../../src/store/schema.js")).contentInventory,
    ).all();
    expect(rows).toHaveLength(2);
    const index = rows.find((r) => r.path === "index.html");
    expect(index?.title).toBe("Updated Home");
  });
});
