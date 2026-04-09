import { askSecret, askConfirm, printSuccess, printError, printInfo } from "../prompts.js";
import { Keychain } from "../../../security/keychain.js";
import type { GlobalDb } from "../../../store/db.js";

const MCP_URL = "https://innotekseoai.com/api/mcp/sse";

async function validateInnotekseoKey(apiKey: string): Promise<boolean> {
  try {
    const url = new URL(MCP_URL);
    url.searchParams.set("apiKey", apiKey);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url.toString(), {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "text/event-stream" },
    });
    clearTimeout(timeout);
    // SSE endpoint returns 200 if the key is valid
    if (res.ok) {
      // Close the SSE stream immediately
      res.body?.cancel();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function enterInnotekseoKeyStep(globalDb: GlobalDb): Promise<boolean> {
  printInfo("InnotekSEO tools (competitor analysis, bulk meta/schema, localizer)");
  printInfo("require an innotekseoai.com subscription key.");
  printInfo("Get one at: https://innotekseoai.com/dashboard/api-keys");
  console.log("");

  const skip = await askConfirm("Skip for now? (local tools only)", false);
  if (skip) {
    printInfo("Skipped. You can add it later with /settings key innotekseo");
    return true;
  }

  const apiKey = await askSecret("innotekseoai.com API key:");
  if (!apiKey) {
    printError("No key entered.");
    return false;
  }

  printInfo("Validating key...");
  const valid = await validateInnotekseoKey(apiKey);

  if (!valid) {
    printError("Could not connect to InnotekSEO MCP server. Check the key and try again.");
    return false;
  }

  const keychain = new Keychain(globalDb);
  await keychain.setApiKey("innotekseo", apiKey);
  printSuccess("InnotekSEO key verified. Saved securely.");
  return true;
}
