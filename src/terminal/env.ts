import type { GlobalConfig } from "./config/types.js";

export interface ResolvedConfig {
  provider: string;
  model: string;
  agentMode: "supervised" | "autopilot";
  ci: boolean;
  envApiKeys: Record<string, string>;
}

const ENV_KEY_MAP: Record<string, string> = {
  GEMINI_API_KEY: "gemini",
  ANTHROPIC_API_KEY: "anthropic",
  OPENAI_API_KEY: "openai",
  INNOTEKSEO_API_KEY: "innotekseo",
};

export function resolveConfig(
  globalConfig: GlobalConfig,
  env: Record<string, string | undefined>,
): ResolvedConfig {
  const provider = env["INNOTEKSEO_PROVIDER"] ?? globalConfig.provider;
  const model = env["INNOTEKSEO_MODEL"] ?? globalConfig.model;
  const agentMode = (env["INNOTEKSEO_MODE"] as "supervised" | "autopilot" | undefined) ?? globalConfig.agentMode;
  const ci = env["CI"] === "true" || env["CI"] === "1";

  const envApiKeys: Record<string, string> = {};
  for (const [envVar, providerName] of Object.entries(ENV_KEY_MAP)) {
    const val = env[envVar];
    if (val) envApiKeys[providerName] = val;
  }

  return { provider, model, agentMode, ci, envApiKeys };
}
