import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { ConfigStore } from "../../src/store/config-store.js";
import { createGlobalDb } from "../../src/store/db.js";

describe("ConfigStore", () => {
  let tmpDir: string;
  let store: ConfigStore;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-test-"));
    const db = createGlobalDb(tmpDir);
    store = new ConfigStore(db);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("registers and retrieves a project", () => {
    const project = store.registerProject({
      name: "Test Site",
      directory: "/home/user/testsite",
      framework: "astro",
    });
    expect(project.id).toBeDefined();
    expect(project.name).toBe("Test Site");
    const retrieved = store.getProject(project.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.framework).toBe("astro");
  });

  it("lists all projects", () => {
    store.registerProject({ name: "Site A", directory: "/a", framework: "html" });
    store.registerProject({ name: "Site B", directory: "/b", framework: "nextjs" });
    const all = store.listProjects();
    expect(all).toHaveLength(2);
  });

  it("updates a project", () => {
    const project = store.registerProject({ name: "Old", directory: "/d", framework: "html" });
    store.updateProject(project.id, { name: "New", liveUrl: "https://example.com" });
    const updated = store.getProject(project.id);
    expect(updated!.name).toBe("New");
    expect(updated!.liveUrl).toBe("https://example.com");
  });

  it("finds project by directory", () => {
    store.registerProject({ name: "My Site", directory: "/home/user/site", framework: "html" });
    const found = store.findByDirectory("/home/user/site");
    expect(found).toBeDefined();
    expect(found!.name).toBe("My Site");
  });

  it("saves and retrieves LLM config", () => {
    store.setLlmConfig({ provider: "gemini", model: "gemini-2.5-flash", isDefault: true });
    const config = store.getDefaultLlmConfig();
    expect(config).toBeDefined();
    expect(config!.provider).toBe("gemini");
  });
});
