import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadGlobalConfig, saveGlobalConfig } from "../../../src/terminal/config/global-config.js";
import { DEFAULT_GLOBAL_CONFIG } from "../../../src/terminal/config/types.js";

describe("GlobalConfig", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-cfg-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns defaults when no config file exists", () => {
    const config = loadGlobalConfig(tmpDir);
    expect(config).toEqual(DEFAULT_GLOBAL_CONFIG);
  });

  it("saves and loads config", () => {
    const custom = { ...DEFAULT_GLOBAL_CONFIG, provider: "anthropic" as const, completedOnboarding: true };
    saveGlobalConfig(tmpDir, custom);
    const loaded = loadGlobalConfig(tmpDir);
    expect(loaded.provider).toBe("anthropic");
    expect(loaded.completedOnboarding).toBe(true);
  });

  it("merges partial config with defaults", () => {
    const configPath = path.join(tmpDir, ".innotekseo", "config.json");
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify({ provider: "openai" }));
    const loaded = loadGlobalConfig(tmpDir);
    expect(loaded.provider).toBe("openai");
    expect(loaded.model).toBe(DEFAULT_GLOBAL_CONFIG.model);
  });
});
