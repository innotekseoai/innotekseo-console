import { printBanner, printInfo, printDivider } from "../prompts.js";
import { VERSION } from "../../../constants.js";

export async function welcomeStep(): Promise<void> {
  printBanner(VERSION);
  printInfo("Let's get you set up in about 60 seconds.");
  printInfo("Press Ctrl+C at any time to quit.");
  printDivider();
  console.log("");
}
