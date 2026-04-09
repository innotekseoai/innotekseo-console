import { askChoice } from "../prompts.js";
import type { GlobalConfig } from "../../config/types.js";

export async function chooseAgentModeStep(config: GlobalConfig): Promise<GlobalConfig> {
  const mode = await askChoice(
    "How carefully should the agent work?",
    [
      { name: "supervised", hint: "asks before changing files (recommended)" },
      { name: "autopilot", hint: "changes files freely, review at the end" },
    ],
    0,
  );
  return { ...config, agentMode: mode as GlobalConfig["agentMode"] };
}
