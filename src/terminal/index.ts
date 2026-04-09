import React from "react";
import { render } from "ink";
import os from "node:os";
import path from "node:path";
import chalk from "chalk";
import { App } from "./ui/App.js";
import { TerminalSession } from "./session.js";
import { runOnboardingWizard, determineOnboardingPath } from "./onboarding/wizard.js";
import { loadGlobalConfig, globalConfigExists } from "./config/global-config.js";
import { loadProjectConfig, projectConfigExists } from "./config/project-config.js";
import { getTerminalCommands } from "./commands/terminal-commands.js";
import { createGlobalDb } from "../store/db.js";
import { Keychain } from "../security/keychain.js";
import type { TerminalMessage } from "./stream-adapter.js";
import { resolveConfig } from "./env.js";

export interface LaunchOptions {
  projectDir: string;
  noOnboarding?: boolean;
  provider?: string;
  prompt?: string;
  quiet?: boolean;
  rekey?: boolean;
}

export async function launch(options: LaunchOptions): Promise<void> {
  const { projectDir } = options;
  const homeDir = os.homedir();
  const globalDir = path.join(homeDir, ".innotekseo");
  const globalDb = createGlobalDb(globalDir);

  let provider: string;
  let model: string;
  let agentMode: "supervised" | "autopilot";
  let projectName: string;
  let isFirstRun = false;

  if (options.noOnboarding) {
    const globalConfig = loadGlobalConfig(homeDir);
    const projectConfig = loadProjectConfig(projectDir);
    provider = options.provider ?? globalConfig.provider;
    model = projectConfig.model || globalConfig.model;
    agentMode = (projectConfig.agentMode || globalConfig.agentMode) as "supervised" | "autopilot";
    projectName = projectConfig.projectName || path.basename(projectDir);
  } else {
    const hasGlobal = globalConfigExists(homeDir);
    const keychain = new Keychain(globalDb);
    const globalConfig = loadGlobalConfig(homeDir);
    const hasKey = await keychain.hasApiKey(globalConfig.provider);
    const hasProject = projectConfigExists(projectDir);

    const onboardingPath = determineOnboardingPath(hasGlobal, hasKey, hasProject);
    isFirstRun = onboardingPath === "full";

    if (onboardingPath !== "skip") {
      const result = await runOnboardingWizard(projectDir, globalDb);
      provider = result.provider;
      model = result.model;
      agentMode = result.agentMode;
      projectName = result.projectName;
    } else {
      const projectConfig = loadProjectConfig(projectDir);
      provider = globalConfig.provider;
      model = projectConfig.model || globalConfig.model;
      agentMode = (projectConfig.agentMode || globalConfig.agentMode) as "supervised" | "autopilot";
      projectName = projectConfig.projectName || path.basename(projectDir);
    }
  }

  // Handle --rekey: force API key re-entry
  if (options.rekey) {
    const globalConfig = loadGlobalConfig(homeDir);
    const { enterApiKeyStep } = await import("./onboarding/steps/enter-api-key.js");
    let keyOk = false;
    while (!keyOk) {
      keyOk = await enterApiKeyStep(globalConfig.provider, globalConfig.model, globalDb);
    }
  }

  const session = new TerminalSession(projectDir, globalDb);
  await session.init();

  for (const cmd of getTerminalCommands()) {
    session.getCommandRegistry().register(cmd);
  }

  // Apply environment variable overrides
  const resolved = resolveConfig(
    { provider: provider as any, model, agentMode, theme: "dark" as const, completedOnboarding: true },
    process.env as Record<string, string>,
  );
  provider = resolved.provider;
  model = resolved.model;
  agentMode = resolved.agentMode;
  const envApiKey = resolved.envApiKeys[provider];

  await session.initLlm(provider, model, envApiKey);
  session.loadContextFiles();

  // Run startup auto-actions
  const startupConfig = loadGlobalConfig(homeDir).startup;
  if (startupConfig?.autoExtractFacts && session.hasAgent()) {
    try { await session.extractAndCacheFacts(); } catch { /* non-critical */ }
  }

  // Session resume
  let initialMessages: TerminalMessage[] = [];
  const recentConvos = session.getRecentConversations();
  if (!resolved.ci && recentConvos.length > 0 && !options.prompt) {
    const latest = recentConvos[0]!;
    const age = Date.now() - latest.updatedAt;
    if (age < 24 * 60 * 60 * 1000) {
      const { askConfirm } = await import("./onboarding/prompts.js");
      const resume = await askConfirm(`Resume last session "${latest.title ?? "Untitled"}"?`, false);
      if (resume) {
        initialMessages = session.resumeConversation(latest.id);
        session.loadSessionMemory(); // Restore session memory from previous run
      } else {
        // New session — clean up stale remediation files from previous runs
        session.cleanRemediationFiles();
      }
    }
  }
  if (!session.getConversationId()) {
    session.startConversation();
  }

  // Non-blocking update check
  if (!resolved.ci) {
    (async () => {
      try {
        const res = await fetch("https://registry.npmjs.org/@innotekseo/terminal/latest", { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          const data = await res.json() as { version: string };
          const { VERSION } = await import("../constants.js");
          if (data.version !== VERSION) {
            process.stderr.write(chalk.yellow(`\n  Update available: ${VERSION} → ${data.version}. Run: npm i -g @innotekseo/terminal\n\n`));
          }
        }
      } catch { /* silent — network unavailable or timeout */ }
    })();
  }

  // Non-interactive mode
  if (options.prompt) {
    if (!session.hasAgent()) {
      console.error("No API key configured. Run `innotekseo` without --prompt to set up.");
      process.exit(1);
    }
    await session.runAgent(options.prompt, {
      onText: (text) => process.stdout.write(text),
      onToolCall: (name) => {
        if (!options.quiet) process.stderr.write(`\n⚡ ${name}\n`);
      },
      onToolResult: () => {},
      onDone: () => {
        process.stdout.write("\n");
      },
    });
    return;
  }

  // Interactive mode
  // Enquirer leaves stdin paused/unref'd after prompts finish.
  // Re-ref and resume so Ink can set up raw mode and keep the event loop alive.
  if (process.stdin.isPaused()) process.stdin.resume();
  process.stdin.ref();

  process.on("SIGINT", () => process.exit(0));
  process.on("SIGTERM", () => process.exit(0));

  const { waitUntilExit } = render(
    React.createElement(App, {
      session,
      agentMode,
      projectName,
      isFirstRun,
      initialMessages,
    }),
  );

  await waitUntilExit();
}
