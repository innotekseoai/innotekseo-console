import { askChoice } from "../prompts.js";
import { PROVIDER_DEFAULTS, type GlobalConfig } from "../../config/types.js";

export async function pickProviderStep(config: GlobalConfig): Promise<GlobalConfig> {
  const provider = await askChoice(
    "Which AI provider do you want to use?",
    [
      { name: "gemini", hint: "recommended, free tier available" },
      { name: "anthropic", hint: "Claude" },
      { name: "openai", hint: "GPT-4o" },
    ],
    0,
  );

  const key = provider as GlobalConfig["provider"];
  return {
    ...config,
    provider: key,
    model: PROVIDER_DEFAULTS[key] ?? config.model,
  };
}
