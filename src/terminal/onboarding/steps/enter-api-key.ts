import { askSecret, printSuccess, printError, printInfo } from "../prompts.js";
import { Keychain } from "../../../security/keychain.js";
import { GeminiProvider } from "../../../llm/gemini.js";
import { AnthropicProvider } from "../../../llm/anthropic.js";
import { OpenAIProvider } from "../../../llm/openai.js";
import type { LlmProvider } from "../../../llm/provider.js";
import type { GlobalDb } from "../../../store/db.js";

const KEY_URLS: Record<string, string> = {
  gemini: "https://aistudio.google.com/apikey",
  anthropic: "https://console.anthropic.com/settings/keys",
  openai: "https://platform.openai.com/api-keys",
};

async function validateKey(provider: string, apiKey: string, model: string): Promise<boolean> {
  let llm: LlmProvider;
  try {
    switch (provider) {
      case "gemini":
        llm = new GeminiProvider(apiKey, model);
        break;
      case "anthropic":
        llm = new AnthropicProvider(apiKey, model);
        break;
      case "openai":
        llm = new OpenAIProvider(apiKey, model);
        break;
      default:
        return false;
    }
    await llm.complete({
      messages: [{ role: "user", content: "Say OK" }],
      maxTokens: 4,
    });
    return true;
  } catch {
    return false;
  }
}

export async function enterApiKeyStep(
  provider: string,
  model: string,
  globalDb: GlobalDb,
): Promise<boolean> {
  const url = KEY_URLS[provider] ?? "";
  if (url) {
    printInfo(`Get a key at: ${url}`);
  }
  printInfo("Keys are stored encrypted in ~/.innotekseo/console.db");
  console.log("");

  const apiKey = await askSecret(`${provider} API key:`);
  if (!apiKey) {
    printError("No key entered.");
    return false;
  }

  printInfo("Validating key...");
  const valid = await validateKey(provider, apiKey, model);

  if (!valid) {
    printError(`Key rejected by ${provider}. Check the key and try again.`);
    return false;
  }

  const keychain = new Keychain(globalDb);
  await keychain.setApiKey(provider, apiKey);
  printSuccess("Key verified. Saved securely.");
  return true;
}
