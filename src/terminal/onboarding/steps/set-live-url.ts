import { ask, printInfo } from "../prompts.js";
import type { ProjectConfig } from "../../config/types.js";

export async function setLiveUrlStep(config: ProjectConfig): Promise<ProjectConfig> {
  printInfo("What is your site's live URL? (used for GEO audits)");
  printInfo("Leave blank to skip — you can set this later with /settings url");
  console.log("");

  const url = await ask("URL:", "");
  return { ...config, liveUrl: url };
}
