import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadProjectConfig, saveProjectConfig, projectConfigExists } from "../../../src/terminal/config/project-config.js";
import { DEFAULT_PROJECT_CONFIG } from "../../../src/terminal/config/types.js";

describe("ProjectConfig", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-proj-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns defaults when no project config exists", () => {
    const config = loadProjectConfig(tmpDir);
    expect(config).toEqual(DEFAULT_PROJECT_CONFIG);
  });

  it("reports config does not exist", () => {
    expect(projectConfigExists(tmpDir)).toBe(false);
  });

  it("saves and loads project config", () => {
    const custom = { ...DEFAULT_PROJECT_CONFIG, projectName: "My Site", framework: "astro", liveUrl: "https://mysite.com" };
    saveProjectConfig(tmpDir, custom);
    expect(projectConfigExists(tmpDir)).toBe(true);
    const loaded = loadProjectConfig(tmpDir);
    expect(loaded.projectName).toBe("My Site");
    expect(loaded.framework).toBe("astro");
  });

  it("merges partial config with defaults", () => {
    const cfgPath = path.join(tmpDir, ".innotekseo", "config.json");
    fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
    fs.writeFileSync(cfgPath, JSON.stringify({ projectName: "Test" }));
    const loaded = loadProjectConfig(tmpDir);
    expect(loaded.projectName).toBe("Test");
    expect(loaded.agentMode).toBe(DEFAULT_PROJECT_CONFIG.agentMode);
  });
});
