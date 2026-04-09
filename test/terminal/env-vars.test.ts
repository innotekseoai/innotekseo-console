import { describe, it, expect } from "vitest";
import { resolveConfig } from "../../src/terminal/env.js";
import { DEFAULT_GLOBAL_CONFIG } from "../../src/terminal/config/types.js";

describe("Environment variable overrides", () => {
  it("uses defaults when no env vars set", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, {});
    expect(result.provider).toBe("gemini");
    expect(result.model).toBe("gemini-2.5-flash");
  });

  it("overrides provider from INNOTEKSEO_PROVIDER", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, { INNOTEKSEO_PROVIDER: "anthropic" });
    expect(result.provider).toBe("anthropic");
  });

  it("overrides model from INNOTEKSEO_MODEL", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, { INNOTEKSEO_MODEL: "gemini-2.5-pro" });
    expect(result.model).toBe("gemini-2.5-pro");
  });

  it("overrides mode from INNOTEKSEO_MODE", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, { INNOTEKSEO_MODE: "autopilot" });
    expect(result.agentMode).toBe("autopilot");
  });

  it("detects CI mode", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, { CI: "true" });
    expect(result.ci).toBe(true);
  });

  it("collects API keys from env vars", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, { GEMINI_API_KEY: "test-key-123" });
    expect(result.envApiKeys["gemini"]).toBe("test-key-123");
  });

  it("does not set CI when env var is absent", () => {
    const result = resolveConfig(DEFAULT_GLOBAL_CONFIG, {});
    expect(result.ci).toBe(false);
  });
});
