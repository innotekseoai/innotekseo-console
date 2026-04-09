#!/usr/bin/env node
import { Command } from "commander";
import { VERSION } from "../src/constants.js";
import { launch } from "../src/terminal/index.js";
import path from "node:path";

const program = new Command();

program
  .name("innotekseo")
  .description("InnotekSEO Terminal — AI-powered SEO from your command line")
  .version(VERSION)
  .option("-d, --dir <path>", "Project directory", process.cwd())
  .option("--no-onboarding", "Skip onboarding wizard")
  .option("--provider <name>", "Override AI provider (gemini, anthropic, openai)")
  .option("--prompt <text>", "Run a single prompt non-interactively and exit")
  .option("--quiet", "Suppress tool call output in non-interactive mode")
  .option("--rekey", "Re-enter API key for the current provider")
  .action(async (options: { dir: string; onboarding: boolean; provider?: string; prompt?: string; quiet?: boolean; rekey?: boolean }) => {
    try {
      await launch({
        projectDir: path.resolve(options.dir),
        noOnboarding: !options.onboarding,
        provider: options.provider,
        prompt: options.prompt,
        quiet: options.quiet,
        rekey: options.rekey,
      });
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

program.parse();
