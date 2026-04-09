import fs from "node:fs";
import path from "node:path";
import type { TerminalMessage, ApprovalResult } from "../../stream-adapter.js";
import { createStreamCallbacks } from "../../stream-adapter.js";
import type { TerminalSession } from "../../session.js";
import { nextId, extractMcpText, isMcpError, buildInstructionPrompt, extractAnalysisId, SUGGESTION_MAP } from "./helpers.js";
import { classifyInstructions, rebuildEditInstructions, buildContentCreationPrompt, buildBlogPostPrompt } from "../../../agent/instruction-classifier.js";

export interface SlashHandlerContext {
  session: TerminalSession;
  args: string[];
  agentMode: "supervised" | "autopilot";
  projectName: string;
  messages: TerminalMessage[];
  setMessages: (updater: (msgs: TerminalMessage[]) => TerminalMessage[]) => void;
  setIsRunning: (v: boolean) => void;
  setCurrentTool: (v: string | null) => void;
  setActiveWorker: (v: string | null) => void;
  setSuggestions: (v: string[]) => void;
  setLastPlan: (v: string | null) => void;
  setTokens: (updater: (prev: { input: number; output: number }) => { input: number; output: number }) => void;
  requestApproval: (toolName: string, toolArgs: Record<string, unknown>) => Promise<ApprovalResult>;
  addToast: (msg: string, color: string) => void;
  exit: () => void;
}

function msg(ctx: SlashHandlerContext, content: string) {
  ctx.setMessages((prev) => [...prev, {
    id: nextId("sys"), role: "assistant" as const, content, timestamp: Date.now(),
  }]);
}

function makeCallbacks(ctx: SlashHandlerContext) {
  return createStreamCallbacks(ctx.setMessages, ctx.setIsRunning, ctx.setCurrentTool, ctx.requestApproval, ctx.setTokens);
}

function suggest(ctx: SlashHandlerContext, cmdName: string) {
  const s = SUGGESTION_MAP[cmdName];
  if (s) ctx.setSuggestions(s);
}

// ─── Plan ───────────────────────────────────────────────────────

async function handlePlan(ctx: SlashHandlerContext): Promise<void> {
  const subCmd = ctx.args[0] ?? "";
  if (!subCmd) {
    msg(ctx, "Usage: /plan <command>  (e.g., /plan fix, /plan audit)\nGenerates an action plan without making changes. Use /act to execute.");
    ctx.setIsRunning(false);
    return;
  }
  const targetCmd = ctx.session.getCommandRegistry().get(subCmd);
  if (!targetCmd || !targetCmd.agentPrompt) {
    msg(ctx, `Unknown or non-agentic command: ${subCmd}`);
    ctx.setIsRunning(false);
    return;
  }
  const planPrompt = targetCmd.agentPrompt.replaceAll("$input.target", ctx.args.slice(1).join(" ") || "all")
    + "\n\nIMPORTANT: This is PLAN MODE. Do NOT call write_file. Only analyze and produce a detailed step-by-step plan of exactly what changes you would make (file paths, line numbers, what to add/remove/change). The user will review and approve before execution.";
  const callbacks = makeCallbacks(ctx);
  try {
    await ctx.session.runAgent(planPrompt, callbacks);
    const resolvedPrompt = targetCmd.agentPrompt.replaceAll("$input.target", ctx.args.slice(1).join(" ") || "all");
    ctx.setLastPlan(resolvedPrompt);
    // Persist plan to disk so /act works across sessions
    ctx.session.saveRemediationPlan(resolvedPrompt, "last-plan.txt");
    ctx.setSuggestions(["/act"]);
  } catch (err) {
    callbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
    callbacks.onDone();
  }
}

// ─── Act ────────────────────────────────────────────────────────

async function handleAct(ctx: SlashHandlerContext): Promise<void> {
  const instructions = ctx.session.readRemediationPlan("remediation-instructions.md");
  const plan = ctx.session.readRemediationPlan("remediation-plan.md");
  const lastPlan = ctx.session.readRemediationPlan("last-plan.txt") ?? null;

  if (!lastPlan && !instructions && !plan) {
    msg(ctx, "No plan to execute. Run /audit, /competitor, or /plan <command> first.\nOr place a remediation-instructions.md in .innotekseo/");
    ctx.setIsRunning(false);
    return;
  }

  // Auto-approve file ops during /act (user approved the plan by running /act)
  const origApproval = ctx.requestApproval;
  const actApproval = async (name: string, args: Record<string, unknown>): Promise<ApprovalResult> => {
    if (name === "edit_file" || name === "write_file" || name === "run_shell") return "allow";
    return origApproval(name, args);
  };

  const baseCallbacks = createStreamCallbacks(
    ctx.setMessages, ctx.setIsRunning, ctx.setCurrentTool,
    actApproval, ctx.setTokens,
  );

  // Track results for summary
  let editSucceeded = 0;
  let editFailed = 0;
  let pagesCreated = 0;
  let blogsDrafted = 0;
  const modifiedFiles = new Set<string>();

  const trackingCallbacks: typeof baseCallbacks = {
    ...baseCallbacks,
    onToolCall(name: string, args: Record<string, unknown>) {
      baseCallbacks.onToolCall(name, args);
    },
    onToolResult(name: string, result: unknown, isError: boolean) {
      if (name === "edit_file") {
        if (isError) editFailed++;
        else editSucceeded++;
      }
      if (name === "write_file" && !isError) pagesCreated++;
      baseCallbacks.onToolResult(name, result, isError);
    },
  };

  try {
    // If we have structured instructions, classify and run in phases
    if (instructions) {
      const classified = classifyInstructions(instructions);
      const analysisContext = plan || instructions;

      // PHASE 1: Edits — remediation worker (strict, temp 0.2)
      if (classified.edits.length > 0) {
        ctx.setActiveWorker(`Phase 1: Applying ${classified.edits.length} edit(s)...`);
        const editMd = rebuildEditInstructions(classified.edits);
        const editPrompt = `Execute these remediation edits. Use edit_file with the Before block as old_text and After block as new_text.
If edit_file fails, read the file ONCE — if new_text already exists, skip (already applied). Retry ONCE max per change. Then move on.
After all edits, output a summary.

${editMd}`;
        await ctx.session.runRemediationWorker(editPrompt, trackingCallbacks);
      }

      // PHASE 2: Content creation — content worker (creative, temp 0.7, with analysis context)
      if (classified.contentCreations.length > 0) {
        ctx.setActiveWorker(`Phase 2: Creating ${classified.contentCreations.length} new content section(s)...`);
        for (const item of classified.contentCreations) {
          const contentPrompt = buildContentCreationPrompt(item);
          await ctx.session.runContentWorkerWithContext(contentPrompt, analysisContext, trackingCallbacks);
        }
      }

      // PHASE 3: Blog posts — content worker with newBlog-style prompts
      if (classified.blogPosts.length > 0) {
        ctx.setActiveWorker(`Phase 3: Drafting ${classified.blogPosts.length} blog post(s)...`);
        // Load counter-content if available (from /competitor)
        const counterContent = ctx.session.readRemediationPlan("counter-content.md") ?? "";
        const fullContext = analysisContext + (counterContent ? `\n\n## Counter-Content Source Material\n\n${counterContent}` : "");

        for (const item of classified.blogPosts) {
          const blogPrompt = buildBlogPostPrompt(item);
          await ctx.session.runContentWorkerWithContext(blogPrompt, fullContext, trackingCallbacks);
          blogsDrafted++;
        }
      }
    } else if (lastPlan) {
      // No structured instructions — run plan directly with main agent
      ctx.setActiveWorker("Executing plan...");
      const TOOL_REMINDER = `\n\nApply ALL changes. Use edit_file for existing files, write_file for new files. After all changes, run "npm run build". Output a summary.`;
      await ctx.session.runAgent(lastPlan + TOOL_REMINDER, trackingCallbacks);
    } else {
      // Remediation plan only — run with main agent to apply the recommended changes
      ctx.setActiveWorker("Executing remediation plan...");
      await ctx.session.runAgent(
        `Read .innotekseo/remediation-plan.md using read_file. It contains an SEO audit and remediation strategy.

Execute the recommended changes:
1. Read each file that needs changes (read_file)
2. Apply surgical edits using edit_file (read the file first, copy exact text for old_text)
3. For new content recommendations, use write_file to create the page
4. After all changes, run "npm run build" via run_shell
5. Output a summary of what was changed

RULES:
- Use edit_file for existing files, write_file for new files only
- Read each file ONCE before editing — copy exact text for old_text
- Keep H1 titles short and natural: "Topic — Brand" pattern
- Use verified data only — don't invent phone numbers, addresses, or dates
- If a change feels risky, skip it and note why
- Do NOT modify redirect pages (meta refresh only)`,
        trackingCallbacks,
      );
    }

    ctx.setActiveWorker(null);

    // Build summary
    const summary = ["", "## Execution Summary", ""];
    if (editSucceeded > 0 || editFailed > 0) {
      summary.push(`**Edits:** ${editSucceeded} applied, ${editFailed} failed`);
    }
    if (pagesCreated > 0) summary.push(`**Pages created:** ${pagesCreated}`);
    if (blogsDrafted > 0) summary.push(`**Blog posts drafted:** ${blogsDrafted}`);
    if (modifiedFiles.size > 0) {
      summary.push("", "**Files touched:**");
      for (const f of modifiedFiles) summary.push(`- ${f}`);
    }
    if (editSucceeded === 0 && pagesCreated === 0 && blogsDrafted === 0 && editFailed === 0) {
      summary.push("No changes were made.");
    }

    baseCallbacks.onText(summary.join("\n"));
    ctx.setLastPlan(null);
  } catch (err) {
    ctx.setActiveWorker(null);
    baseCallbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
    baseCallbacks.onDone();
  }
}

// ─── Bug ────────────────────────────────────────────────────────

async function handleBug(ctx: SlashHandlerContext): Promise<void> {
  const { VERSION } = await import("../../../constants.js");
  const recentMsgs = ctx.messages
    .filter((m) => m.role !== "tool")
    .slice(-5)
    .map((m) => `**${m.role}:** ${m.content.slice(0, 200)}`)
    .join("\n\n");
  const body = [
    "## Bug Report", "",
    `**Version:** ${VERSION}`, `**Node:** ${process.version}`,
    `**OS:** ${process.platform} ${process.arch}`,
    `**Provider:** ${ctx.session.getProviderName()} (${ctx.session.getModelName()})`,
    `**Framework:** ${ctx.session.getFramework() ?? "none"}`,
    "", "## Recent Conversation", "", recentMsgs || "(no messages)",
    "", "## Description", "", "(Please describe what went wrong)",
  ].join("\n");
  const url = `https://github.com/innotekseoai/innotekseo-console/issues/new?title=Bug+Report&body=${encodeURIComponent(body)}`;
  try {
    const { default: openUrl } = await import("open");
    await openUrl(url);
    msg(ctx, "Opened GitHub issue form in your browser.");
  } catch {
    msg(ctx, `Could not open browser. Copy this URL:\n${url}`);
  }
  ctx.setIsRunning(false);
}

// ─── Connect ────────────────────────────────────────────────────

async function handleConnect(ctx: SlashHandlerContext): Promise<void> {
  const key = ctx.args.join("").trim();
  if (!key) {
    msg(ctx, "Usage: /connect <your-innotekseoai-api-key>\nGet one at: https://innotekseoai.com/dashboard/api-keys");
    ctx.setIsRunning(false);
    return;
  }
  msg(ctx, "Connecting to InnotekSEO MCP server...");
  const result = await ctx.session.setInnotekseoKeyAndConnect(key);
  ctx.setMessages((prev) => {
    const updated = [...prev];
    const last = updated[updated.length - 1]!;
    updated[updated.length - 1] = {
      ...last,
      content: result.ok
        ? `Connected! ${ctx.session.getMcpToolCount()} MCP tools available (competitor research, bulk meta/schema, localizer, geo audit).`
        : `Failed to connect: ${result.error}`,
    };
    return updated;
  });
  ctx.setIsRunning(false);
}

// ─── Status ─────────────────────────────────────────────────────

function handleStatus(ctx: SlashHandlerContext): void {
  const mcpCount = ctx.session.getMcpToolCount();
  const localCount = ctx.session.getToolCount() - mcpCount;
  const lines = [
    `Provider:  ${ctx.session.getProviderName()}`,
    `Model:     ${ctx.session.getModelName()}`,
    `Mode:      ${ctx.agentMode}`,
    `Project:   ${ctx.projectName}`,
    `Framework: ${ctx.session.getFramework() ?? "unknown"}`,
    `Directory: ${ctx.session.getProjectDir()}`,
    `Tools:     ${localCount} local` + (mcpCount > 0 ? ` + ${mcpCount} MCP (auto-reconnect enabled)` : " (MCP not connected)"),
    `Commands:  ${ctx.session.getCommandCount()}`,
  ];
  const liveUrl = ctx.session.getLiveUrl();
  if (liveUrl) lines.push(`Live URL:  ${liveUrl}`);
  const skills = ctx.session.getLoadedSkills();
  if (skills.length > 0) lines.push(`Skills:    ${skills.join(", ")}`);
  const workers: string[] = [];
  if (ctx.session.hasContentWorker()) workers.push("content writer");
  workers.push("remediation executor");
  lines.push(`Workers:   ${workers.join(", ")}`);
  msg(ctx, lines.join("\n"));
  ctx.setIsRunning(false);
}

// ─── Write ──────────────────────────────────────────────────────

async function handleWrite(ctx: SlashHandlerContext): Promise<void> {
  const topic = ctx.args.join(" ").trim();
  if (!topic) {
    msg(ctx, "Usage: /write <what to create>\nExamples:\n  /write blog post about 3D printing tips\n  /write product description for custom lamps\n  /write FAQ section for the materials page");
    ctx.setIsRunning(false);
    return;
  }
  if (!ctx.session.hasContentWorker()) {
    msg(ctx, "Content worker not available. Make sure an LLM provider is configured.");
    ctx.setIsRunning(false);
    return;
  }
  const callbacks = makeCallbacks(ctx);
  try {
    ctx.setActiveWorker("Content worker writing...");
    // Auto-inject analysis context if available (from recent /audit or /competitor)
    const analysisContext = ctx.session.getSessionData("lastAuditResult")
      || ctx.session.readRemediationPlan("remediation-plan.md")
      || "";
    if (analysisContext) {
      await ctx.session.runContentWorkerWithContext(topic, analysisContext, callbacks);
    } else {
      await ctx.session.runContentWorker(topic, callbacks);
    }
    ctx.setActiveWorker(null);
  } catch (err) {
    ctx.setActiveWorker(null);
    callbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
    callbacks.onDone();
  }
}

// ─── Model ──────────────────────────────────────────────────────

async function handleModel(ctx: SlashHandlerContext): Promise<void> {
  const val = ctx.args.join(" ").trim();
  if (!val) {
    msg(ctx, `Current: ${ctx.session.getProviderName()} / ${ctx.session.getModelName()}\nUsage: /model <name>  e.g., /model gemini-2.5-pro`);
    ctx.setIsRunning(false);
    return;
  }
  let provider = ctx.session.getProviderName();
  if (val.startsWith("claude")) provider = "anthropic";
  else if (val.startsWith("gpt") || val.startsWith("o1") || val.startsWith("o3")) provider = "openai";
  else if (val.startsWith("gemini")) provider = "gemini";
  const result = await ctx.session.switchModel(provider, val);
  msg(ctx, result.ok ? `Switched to ${provider} / ${val}` : `Failed: ${result.error}`);
  ctx.setIsRunning(false);
}

// ─── Help ───────────────────────────────────────────────────────

function handleHelp(ctx: SlashHandlerContext): void {
  const summaries = ctx.session.getCommandRegistry().getSummaries();
  const lines = summaries.map((s) => `  /${s.name.padEnd(12)} ${s.description}`);
  lines.unshift("Available commands:\n");
  lines.push("", "  ! <cmd>      Run a shell command");
  msg(ctx, lines.join("\n"));
  ctx.setIsRunning(false);
}

// ─── Settings ───────────────────────────────────────────────────

async function handleSettings(ctx: SlashHandlerContext): Promise<void> {
  const sub = (ctx.args[0] ?? "").toLowerCase();
  const val = ctx.args.slice(1).join(" ").trim();

  const MODEL_OPTIONS: Record<string, string[]> = {
    gemini: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    anthropic: ["claude-sonnet-4-20250514", "claude-haiku-4-5-20251001", "claude-opus-4-20250514"],
    openai: ["gpt-4o", "gpt-4o-mini", "o3-mini"],
  };
  const PROVIDER_OPTIONS = ["gemini", "anthropic", "openai"];
  const MODE_OPTIONS = ["supervised", "autopilot"];

  const resolveModel = (input: string): { provider: string; model: string } => {
    const idx = parseInt(input) - 1;
    const currentProvider = ctx.session.getProviderName();
    const models = MODEL_OPTIONS[currentProvider] ?? [];
    if (!isNaN(idx) && idx >= 0 && idx < models.length) {
      return { provider: currentProvider, model: models[idx]! };
    }
    let provider = currentProvider;
    if (input.startsWith("claude")) provider = "anthropic";
    else if (input.startsWith("gpt") || input.startsWith("o1") || input.startsWith("o3")) provider = "openai";
    else if (input.startsWith("gemini")) provider = "gemini";
    if (!PROVIDER_OPTIONS.includes(provider)) provider = currentProvider;
    return { provider, model: input };
  };

  if (sub === "model") {
    if (!val) {
      const p = ctx.session.getProviderName();
      const models = MODEL_OPTIONS[p] ?? [];
      const current = ctx.session.getModelName();
      const lines = [`Current model: ${current} (${p})`, "", "Available models:"];
      models.forEach((m, i) => lines.push(`  ${i + 1}. ${m}${m === current ? " <- current" : ""}`));
      lines.push("", "Usage: /settings model <name or number>");
      msg(ctx, lines.join("\n"));
      ctx.setSuggestions(models.map((m) => `/settings model ${m}`));
      ctx.setIsRunning(false);
      return;
    }
    const { provider, model } = resolveModel(val);
    const result = await ctx.session.switchModel(provider, model);
    msg(ctx, result.ok ? `Switched to ${provider} / ${model}` : `Failed: ${result.error}`);
    ctx.setIsRunning(false);
    return;
  }

  if (sub === "provider") {
    if (!val) {
      const current = ctx.session.getProviderName();
      const lines = [`Current provider: ${current}`, "", "Available providers:"];
      PROVIDER_OPTIONS.forEach((p, i) => {
        const models = MODEL_OPTIONS[p] ?? [];
        lines.push(`  ${i + 1}. ${p}${p === current ? " <- current" : ""} (${models[0]})`);
      });
      lines.push("", "Usage: /settings provider <name or number>");
      msg(ctx, lines.join("\n"));
      ctx.setSuggestions(PROVIDER_OPTIONS.map((p) => `/settings provider ${p}`));
      ctx.setIsRunning(false);
      return;
    }
    const idx = parseInt(val) - 1;
    const picked = (!isNaN(idx) && idx >= 0 && idx < PROVIDER_OPTIONS.length) ? PROVIDER_OPTIONS[idx]! : val;
    const defaults: Record<string, string> = { gemini: "gemini-2.5-flash", anthropic: "claude-sonnet-4-20250514", openai: "gpt-4o" };
    const model = defaults[picked] ?? picked;
    const result = await ctx.session.switchModel(picked, model);
    msg(ctx, result.ok ? `Switched to ${picked} / ${model}` : `Failed: ${result.error}`);
    ctx.setIsRunning(false);
    return;
  }

  if (sub === "mode") {
    if (!val) {
      const lines = [`Current mode: ${ctx.agentMode}`, "", "Available modes:"];
      MODE_OPTIONS.forEach((m, i) => lines.push(`  ${i + 1}. ${m}${m === ctx.agentMode ? " <- current" : ""}`));
      lines.push("", "  supervised: agent asks approval for writes");
      lines.push("  autopilot:  agent executes all tools without asking");
      lines.push("", "Usage: /settings mode <name or number>");
      msg(ctx, lines.join("\n"));
      ctx.setSuggestions(MODE_OPTIONS.map((m) => `/settings mode ${m}`));
      ctx.setIsRunning(false);
      return;
    }
    const idx = parseInt(val) - 1;
    const picked = (!isNaN(idx) && idx >= 0 && idx < MODE_OPTIONS.length) ? MODE_OPTIONS[idx]! : val;
    if (!MODE_OPTIONS.includes(picked)) {
      msg(ctx, `Unknown mode: ${picked}. Use "supervised" or "autopilot".`);
      ctx.setIsRunning(false);
      return;
    }
    try {
      const os = await import("node:os");
      const { loadGlobalConfig, saveGlobalConfig } = await import("../../config/global-config.js");
      const { loadProjectConfig, saveProjectConfig } = await import("../../config/project-config.js");
      const gc = loadGlobalConfig(os.homedir());
      gc.agentMode = picked as "supervised" | "autopilot";
      saveGlobalConfig(os.homedir(), gc);
      const pc = loadProjectConfig(ctx.session.getProjectDir());
      pc.agentMode = picked as "supervised" | "autopilot";
      saveProjectConfig(ctx.session.getProjectDir(), pc);
      msg(ctx, `Mode set to ${picked}. Saved for future sessions.\nNote: approval behavior updates on next command.`);
    } catch {
      msg(ctx, `Mode set to ${picked} for this session.`);
    }
    ctx.setIsRunning(false);
    return;
  }

  if (sub === "url") {
    const current = ctx.session.getLiveUrl();
    if (!val) {
      msg(ctx, current ? `Live URL: ${current}\nTo change: /settings url <domain>` : "No live URL set.\nUsage: /settings url example.com");
      ctx.setIsRunning(false);
      return;
    }
    ctx.session.setLiveUrl(val);
    msg(ctx, `Live URL set to: ${ctx.session.getLiveUrl()}`);
    ctx.setIsRunning(false);
    return;
  }

  if (sub === "key") {
    const provider = val || ctx.session.getProviderName();
    msg(ctx, `To re-enter API key for ${provider}, restart with: innotekseo --rekey\nFor MCP key: /connect <key>`);
    ctx.setIsRunning(false);
    return;
  }

  // /settings (no args) — show overview
  const liveUrl = ctx.session.getLiveUrl();
  msg(ctx, [
    "Settings:", "",
    `  Provider:  ${ctx.session.getProviderName()}   -> /settings provider`,
    `  Model:     ${ctx.session.getModelName()}   -> /settings model`,
    `  Mode:      ${ctx.agentMode}   -> /settings mode`,
    `  Live URL:  ${liveUrl || "(not set)"}   -> /settings url`,
    `  API key:   ****   -> /settings key`,
    `  MCP:       ${ctx.session.hasMcp() ? "connected" : "not connected"}   -> /connect`,
  ].join("\n"));
  ctx.setIsRunning(false);
}

// ─── Reset ──────────────────────────────────────────────────────

function handleReset(ctx: SlashHandlerContext): void {
  ctx.session.resetConversation();
  ctx.session.loadContextFiles();
  ctx.setMessages(() => []);
  ctx.setTokens(() => ({ input: 0, output: 0 }));
  ctx.addToast("\u2713 Conversation reset.", "green");
  ctx.setIsRunning(false);
}

// ─── History ────────────────────────────────────────────────────

function handleHistory(ctx: SlashHandlerContext): void {
  const count = parseInt(ctx.args[0] ?? "10", 10) || 10;
  const recent = ctx.messages.filter((m) => m.role !== "tool").slice(-count);
  const lines = recent.map((m) => `[${m.role}] ${m.content.slice(0, 200)}`);
  msg(ctx, lines.length > 0 ? lines.join("\n\n") : "(no messages yet)");
  ctx.setIsRunning(false);
}

// ─── Sessions ───────────────────────────────────────────────────

function handleSessions(ctx: SlashHandlerContext): void {
  const convos = ctx.session.getRecentConversations();
  if (convos.length === 0) {
    msg(ctx, "No saved sessions.");
  } else {
    const lines = convos.slice(0, 10).map((c, i) => {
      const age = Date.now() - c.updatedAt;
      const ago = age < 3600000 ? `${Math.round(age / 60000)}m ago` : `${Math.round(age / 3600000)}h ago`;
      return `  ${i + 1}. ${c.title ?? "Untitled"} (${ago})`;
    });
    lines.unshift("Recent sessions:\n");
    msg(ctx, lines.join("\n"));
  }
  ctx.setIsRunning(false);
}

// ─── Compact ────────────────────────────────────────────────────

function handleCompact(ctx: SlashHandlerContext): void {
  const history = ctx.messages
    .filter((m) => m.role !== "tool")
    .map((m) => `${m.role}: ${m.content.slice(0, 300)}`)
    .join("\n");
  const agent = ctx.session.getAgent();
  if (agent) {
    agent.reset();
    agent.addContext("Previous conversation summary:\n" + history);
    ctx.session.loadContextFiles();
    ctx.addToast("\u2713 Session compacted. Context preserved as summary.", "green");
    ctx.setMessages(() => []);
    ctx.setTokens(() => ({ input: 0, output: 0 }));
  }
  ctx.setIsRunning(false);
}

// ─── Startup ────────────────────────────────────────────────────

async function handleStartup(ctx: SlashHandlerContext): Promise<void> {
  const setting = (ctx.args[0] ?? "").toLowerCase();
  const value = (ctx.args[1] ?? "").toLowerCase();

  const os = await import("node:os");
  const { loadGlobalConfig, saveGlobalConfig } = await import("../../config/global-config.js");
  const gc = loadGlobalConfig(os.homedir());
  if (!gc.startup) gc.startup = {};

  if (!setting) {
    const lines = [
      "Startup configuration:", "",
      `  scan:   ${gc.startup.autoScan ? "on" : "off"}   - auto-run /scan on launch`,
      `  facts:  ${gc.startup.autoExtractFacts ? "on" : "off"}   - auto-extract facts on launch`,
      "",
      "Usage: /startup <setting> <on|off>",
      "Example: /startup scan on",
    ];
    msg(ctx, lines.join("\n"));
    ctx.setIsRunning(false);
    return;
  }

  if (value !== "on" && value !== "off") {
    msg(ctx, `Usage: /startup ${setting} <on|off>`);
    ctx.setIsRunning(false);
    return;
  }

  const enabled = value === "on";
  switch (setting) {
    case "scan": gc.startup.autoScan = enabled; break;
    case "facts": gc.startup.autoExtractFacts = enabled; break;
    default:
      msg(ctx, `Unknown startup setting: ${setting}. Available: scan, facts`);
      ctx.setIsRunning(false);
      return;
  }

  saveGlobalConfig(os.homedir(), gc);
  msg(ctx, `Startup ${setting} set to ${value}. Saved for future sessions.`);
  ctx.addToast("\u2713 Startup " + setting + ": " + value, "green");
  ctx.setIsRunning(false);
}

// ─── Remember ────────────────────────────────────────────────────

function handleRemember(ctx: SlashHandlerContext): void {
  const preference = ctx.args.join(" ").trim();
  if (!preference) {
    msg(ctx, "Usage: /remember <preference>\nExamples:\n  /remember always use short H1 titles\n  /remember use FAQ schema on all service pages\n  /remember brand voice is professional and direct");
    ctx.setIsRunning(false);
    return;
  }
  // Save to session memory (immediate) and project memory file (persistent)
  const memDir = path.join(ctx.session.getProjectDir(), ".innotekseo");
  const memFile = path.join(memDir, "preferences.md");
  try {
    fs.mkdirSync(memDir, { recursive: true });
    const today = new Date().toISOString().split("T")[0];
    let content = "";
    if (fs.existsSync(memFile)) {
      content = fs.readFileSync(memFile, "utf-8");
    }
    if (!content.includes("# Project Preferences")) {
      content = "# Project Preferences (saved by /remember)\n\n";
    }
    content += `- ${preference} *(${today})*\n`;
    fs.writeFileSync(memFile, content, "utf-8");
    msg(ctx, `Saved: "${preference}"\nThis preference will be loaded in future sessions.`);
    ctx.addToast("\u2713 Preference saved", "green");
  } catch {
    msg(ctx, "Failed to save preference.");
  }
  ctx.setIsRunning(false);
}

// ─── MCP: Competitor ────────────────────────────────────────────

async function handleCompetitorMcp(ctx: SlashHandlerContext): Promise<void> {
  // Clean stale files from previous runs so /act gets fresh instructions
  ctx.session.cleanRemediationFiles();
  ctx.setActiveWorker("Running competitor analysis via MCP...");
  const topic = ctx.args.join(" ");
  const liveUrl = ctx.session.getLiveUrl();
  const callbacks = makeCallbacks(ctx);

  try {
    let researchText = "";
    callbacks.onToolCall("get_competitor_research", { url: liveUrl || ctx.session.getProjectDir() });
    try {
      const research = await ctx.session.callMcpTool("get_competitor_research", { url: liveUrl || ctx.session.getProjectDir() });
      if (isMcpError(research)) {
        callbacks.onToolResult("get_competitor_research", extractMcpText(research), true);
        researchText = `(Error: ${extractMcpText(research)})`;
      } else {
        researchText = extractMcpText(research);
        callbacks.onToolResult("get_competitor_research", researchText.slice(0, 200) + "...", false);
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      callbacks.onToolResult("get_competitor_research", errMsg, true);
      researchText = `(Error: ${errMsg})`;
    }

    let counterText = "";
    if (!researchText.startsWith("(Error")) {
      try {
        callbacks.onToolCall("get_geo_audit", { url: liveUrl });
        const audit = await ctx.session.callMcpTool("get_geo_audit", { url: liveUrl });
        const auditText = extractMcpText(audit);
        callbacks.onToolResult("get_geo_audit", auditText.slice(0, 200) + "...", false);

        const analysisId = extractAnalysisId(auditText);
        if (analysisId) ctx.session.saveAnalysisCache(analysisId, liveUrl);

        if (analysisId) {
          const gapMatch = researchText.match(/(?:gap|missing|opportunity|weakness)[:\s]*([^\n]{10,100})/i);
          const gap = gapMatch?.[1]?.trim() || topic || "content gaps identified in competitor analysis";
          callbacks.onToolCall("run_counter_measure", { analysisId, gap, provider: "gemini" });
          const counter = await ctx.session.callMcpTool("run_counter_measure", { analysisId, gap, provider: "gemini" });
          if (isMcpError(counter)) {
            callbacks.onToolResult("run_counter_measure", extractMcpText(counter), true);
            counterText = `(MCP error: ${extractMcpText(counter)})`;
          } else {
            counterText = extractMcpText(counter);
            callbacks.onToolResult("run_counter_measure", counterText.slice(0, 200) + "...", false);
          }
        } else {
          counterText = "(Skipped: could not extract analysisId from GEO audit)";
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        callbacks.onToolResult("run_counter_measure", errMsg, true);
        counterText = `(Error: ${errMsg})`;
      }
    }

    ctx.session.saveRemediationPlan(researchText, "competitor-research.json");
    // Save counter-content as source material for /act Phase 3 blog generation
    if (counterText && !counterText.startsWith("(")) {
      ctx.session.saveRemediationPlan(counterText, "counter-content.md");
    }
    const planHeader = [
      "# Competitor Analysis & Remediation Plan", "",
      `**Project:** ${ctx.session.getProjectDir()}`,
      `**URL:** ${liveUrl || "(no live URL)"}`,
      `**Generated:** ${new Date().toISOString().split("T")[0]}`,
      `**Topic:** ${topic || "(general)"}`,
      "", "---", "", "## Competitor Research", "", researchText,
      "", "---", "", "## Counter-Content Strategy", "",
      counterText || "(skipped — competitor research failed)",
    ].join("\n");
    ctx.session.saveRemediationPlan(planHeader, "remediation-plan.md");

    // Present summary to user
    const summaryLines = [
      "", "## Competitor Analysis Complete", "",
      `Research and counter-content strategy saved to \`.innotekseo/remediation-plan.md\`.`,
      "",
    ];
    if (counterText && !counterText.startsWith("(")) {
      summaryLines.push("Counter-content strategy generated. Run `/act` to create new pages, or `/write` to draft specific content.");
    } else {
      summaryLines.push("Run `/act` to apply recommended changes, or `/write` to generate content.");
    }
    callbacks.onText(summaryLines.join("\n"));
    callbacks.onDone();
    ctx.setLastPlan(null);

    // Record in session memory
    const gaps = researchText.split("\n").filter((l) => /gap|missing|opportunity/i.test(l)).slice(0, 5).map((l) => l.trim());
    ctx.session.memory.recordFinding("competitor", "Competitor analysis completed", gaps, undefined);
  } catch (err) {
    callbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
    callbacks.onDone();
  }
  ctx.setActiveWorker(null);
  ctx.setSuggestions(ctx.session.memory.getDynamicSuggestions());
}

// ─── MCP: Audit ─────────────────────────────────────────────────

async function handleAuditMcp(ctx: SlashHandlerContext): Promise<void> {
  // Clean stale files from previous runs so /act gets fresh instructions
  ctx.session.cleanRemediationFiles();
  ctx.setActiveWorker("Running SEO audit via MCP...");
  const callbacks = makeCallbacks(ctx);
  try {
    const liveUrl = ctx.session.getLiveUrl();
    let auditText = "";
    callbacks.onToolCall("get_geo_audit", { url: liveUrl });
    try {
      const audit = await ctx.session.callMcpTool("get_geo_audit", { url: liveUrl });
      if (isMcpError(audit)) {
        callbacks.onToolResult("get_geo_audit", extractMcpText(audit), true);
        auditText = `(Error: ${extractMcpText(audit)})`;
      } else {
        auditText = extractMcpText(audit);
        callbacks.onToolResult("get_geo_audit", auditText.slice(0, 200) + "...", false);
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      callbacks.onToolResult("get_geo_audit", errMsg, true);
      auditText = `(Error: ${errMsg})`;
    }

    if (!auditText.startsWith("(Error")) {
      const aidFromAudit = extractAnalysisId(auditText);
      if (aidFromAudit) ctx.session.saveAnalysisCache(aidFromAudit, liveUrl);
      ctx.session.setSessionData("lastAuditResult", auditText.slice(0, 5000));
    }

    let strategyText = "";
    if (!auditText.startsWith("(Error")) {
      callbacks.onToolCall("generate_remediation_strategy", { url: liveUrl });
      try {
        const strategy = await ctx.session.callMcpTool("generate_remediation_strategy", { url: liveUrl });
        if (isMcpError(strategy)) {
          callbacks.onToolResult("generate_remediation_strategy", extractMcpText(strategy), true);
          strategyText = `(Error: ${extractMcpText(strategy)})`;
        } else {
          strategyText = extractMcpText(strategy);
          callbacks.onToolResult("generate_remediation_strategy", strategyText.slice(0, 200) + "...", false);
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        callbacks.onToolResult("generate_remediation_strategy", errMsg, true);
        strategyText = `(Error: ${errMsg})`;
      }
    }

    ctx.session.saveRemediationPlan(auditText, "geo-audit.json");
    const planContent = [
      "# SEO Audit & Remediation Plan", "",
      `**URL:** ${liveUrl}`, `**Generated:** ${new Date().toISOString().split("T")[0]}`,
      "", "---", "", "## GEO Audit Results", "", auditText,
      "", "---", "", "## Remediation Strategy", "",
      strategyText || "(skipped — audit failed)",
    ].join("\n");
    ctx.session.saveRemediationPlan(planContent, "remediation-plan.md");

    // Record findings in session memory
    const { SessionMemory: SM } = await import("../../session-memory.js");
    const extracted = SM.extractFindings(strategyText || auditText);
    ctx.session.memory.recordFinding("audit", "GEO audit completed", extracted.keyPoints, extracted.score);

    // Record audit snapshot in project memory for trend tracking
    const pm = ctx.session.getProjectMemory();
    if (pm) {
      const scoreNum = extracted.score ? parseFloat(extracted.score) : undefined;
      pm.recordAuditSnapshot(liveUrl, { overall: scoreNum, findings: extracted.keyPoints });
    }

    // Present the audit results to the user
    const summaryLines = [
      "", "## Audit Complete", "",
      `GEO audit and remediation strategy saved to \`.innotekseo/remediation-plan.md\`.`,
      "",
    ];
    if (strategyText && !strategyText.startsWith("(Error")) {
      summaryLines.push("**Remediation strategy highlights:**");
      const bullets = strategyText.split("\n")
        .filter((l) => l.trim().startsWith("-") || l.trim().startsWith("*"))
        .slice(0, 5)
        .map((l) => l.trim());
      if (bullets.length > 0) summaryLines.push(...bullets);
      summaryLines.push("");
    }
    summaryLines.push("Run `/act` to execute recommended changes.");
    summaryLines.push('Or use `/write <topic>` to generate specific content (e.g., `/write FAQ for services`).');
    callbacks.onText(summaryLines.join("\n"));
    callbacks.onDone();
    ctx.setLastPlan(null);
  } catch (err) {
    callbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
    callbacks.onDone();
  }
  ctx.setActiveWorker(null);
  // Use dynamic suggestions from memory instead of static map
  const dynamicSuggestions = ctx.session.memory.getDynamicSuggestions();
  ctx.setSuggestions(dynamicSuggestions);
}

// ─── Built-in command executor ──────────────────────────────────

async function handleBuiltInCommand(ctx: SlashHandlerContext, cmdName: string): Promise<void> {
  const cmd = ctx.session.getCommandRegistry().get(cmdName);
  const executor = ctx.session.getCommandExecutor();
  if (!cmd || !executor) return;

  const userArgs: Record<string, string> = {};
  if (cmd.args && cmd.args.length >= 1 && ctx.args.length > 0) {
    userArgs[cmd.args[0]!.name] = ctx.args.join(" ");
  }
  if (cmd.args) {
    for (const argDef of cmd.args) {
      if (!(argDef.name in userArgs) && argDef.default !== undefined) {
        userArgs[argDef.name] = argDef.default;
      }
    }
    // Check for missing required args
    const missing = cmd.args.filter((a) => a.required && !(a.name in userArgs));
    if (missing.length > 0) {
      msg(ctx, `Usage: /${cmdName} <${missing.map((a) => a.name).join("> <")}>\n${cmd.description}`);
      ctx.setIsRunning(false);
      return;
    }
  }

  const callbacks = makeCallbacks(ctx);
  // Capture agent text output directly (ctx.messages is a stale snapshot)
  let capturedOutput = "";
  const wrappedCallbacks = {
    ...callbacks,
    onText(text: string) { capturedOutput += text; callbacks.onText(text); },
  };

  try {
    if (cmd.type === "agentic" && cmd.agentPrompt) {
      let prompt = cmd.agentPrompt;
      for (const [key, val] of Object.entries(userArgs)) {
        prompt = prompt.replaceAll(`$input.${key}`, val);
      }

      const CONTENT_CMDS = new Set(["newBlog"]);
      if (CONTENT_CMDS.has(cmdName) && ctx.session.hasContentWorker()) {
        ctx.setActiveWorker("Content worker writing...");
        await ctx.session.runContentWorker(prompt, wrappedCallbacks);
        ctx.setActiveWorker(null);
      } else if (cmd.readOnly) {
        // Analysis-only commands: restrict to read-only tools (no edit/write)
        ctx.setActiveWorker(`Analyzing (/${cmdName})...`);
        await ctx.session.runAgentReadOnly(prompt, wrappedCallbacks);
        ctx.setActiveWorker(null);
      } else {
        // Use a fresh agent (clean history) so it focuses on THIS command,
        // not confused by prior audit/fix/competitor conversation
        ctx.setActiveWorker(`Running /${cmdName}...`);
        await ctx.session.runAgentFresh(prompt, wrappedCallbacks);
        ctx.setActiveWorker(null);
      }

      // Analysis commands (audit/competitor): save the plan and generate instructions
      const ANALYSIS_CMDS = new Set(["audit", "competitor"]);
      if (ANALYSIS_CMDS.has(cmdName)) {
        if (capturedOutput.length > 50) {
          const planContent = [
            `# ${cmdName === "audit" ? "SEO Audit" : "Competitor Analysis"} & Remediation Plan`,
            "",
            `**Project:** ${ctx.session.getProjectDir()}`,
            `**URL:** ${ctx.session.getLiveUrl() || "(no live URL)"}`,
            `**Generated:** ${new Date().toISOString().split("T")[0]}`,
            "",
            "---",
            "",
            capturedOutput,
          ].join("\n");
          ctx.session.saveRemediationPlan(planContent, "remediation-plan.md");

          // Generate remediation instructions file via agent
          const fw = ctx.session.getFramework() ?? "html";
          const instrPrompt = buildInstructionPrompt(
            `${cmdName} analysis (/${cmdName})`,
            ".innotekseo/remediation-plan.md",
            fw,
          );
          ctx.setActiveWorker("Generating remediation instructions...");
          await ctx.session.runAgent(instrPrompt, callbacks);
          ctx.setActiveWorker(null);
        }
        ctx.setLastPlan(null);

        // Record in session memory (non-MCP path)
        const { SessionMemory: SM } = await import("../../session-memory.js");
        const extracted = SM.extractFindings(capturedOutput);
        ctx.session.memory.recordFinding(
          cmdName as "audit" | "competitor",
          `${cmdName} completed (local analysis)`,
          extracted.keyPoints,
          extracted.score,
        );
      }
    } else {
      const result = await executor.execute(cmd, userArgs, { onAgentText: callbacks.onText });
      if (result.success) {
        const summary = typeof result.data === "string" ? result.data : JSON.stringify(result.data, null, 2);
        callbacks.onText(summary);
      } else {
        callbacks.onText(`Error: ${result.error}`);
      }
      callbacks.onDone();
    }
  } catch (err) {
    callbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
    callbacks.onDone();
  }
  // Use dynamic suggestions from session memory if available, otherwise static
  const dynamicSugs = ctx.session.memory.getDynamicSuggestions();
  if (dynamicSugs.length > 0) {
    ctx.setSuggestions(dynamicSugs);
  } else {
    suggest(ctx, cmdName);
  }
}

// ─── Main dispatcher ────────────────────────────────────────────

type SlashHandler = (ctx: SlashHandlerContext) => Promise<void> | void;

const TERMINAL_HANDLERS: Record<string, SlashHandler> = {
  plan: handlePlan,
  act: handleAct,
  bug: handleBug,
  connect: handleConnect,
  status: handleStatus,
  write: handleWrite,
  model: handleModel,
  help: handleHelp,
  settings: handleSettings,
  reset: handleReset,
  history: handleHistory,
  sessions: handleSessions,
  compact: handleCompact,
  remember: handleRemember,
  startup: handleStartup,
};

/**
 * Dispatch a slash command. Returns true if handled, false if the command
 * should fall through to the agent as natural language.
 */
export async function dispatchSlashCommand(
  text: string,
  ctx: SlashHandlerContext,
): Promise<boolean> {
  const parts = text.slice(1).split(/\s+/);
  const cmdName = parts[0] ?? "";
  const rest = parts.slice(1);
  ctx.args = rest;

  // Exit
  if (cmdName === "exit" || cmdName === "quit") {
    ctx.exit();
    return true;
  }

  // Terminal-only handlers
  const handler = TERMINAL_HANDLERS[cmdName];
  if (handler) {
    await handler(ctx);
    return true;
  }

  // MCP-specific overrides — check if MCP tools are registered (auto-reconnect handles connection)
  const hasMcpTools = ctx.session.getMcpToolCount() > 0;
  if (cmdName === "competitor" && hasMcpTools) {
    await handleCompetitorMcp(ctx);
    return true;
  }
  if (cmdName === "audit" && hasMcpTools && ctx.session.getLiveUrl()) {
    await handleAuditMcp(ctx);
    return true;
  }

  // Inform user when audit/competitor runs without MCP (local-only mode)
  const MCP_ENHANCED = new Set(["audit", "competitor", "schema", "meta", "localize"]);
  if (MCP_ENHANCED.has(cmdName) && !hasMcpTools) {
    msg(ctx, "Note: InnotekSEO MCP tools not connected — running local analysis only.\nFor full GEO audit scores and competitor research, connect with: /connect <api-key>");
  }

  // Built-in commands (scan, fix, schema, meta, etc.)
  const cmd = ctx.session.getCommandRegistry().get(cmdName);
  const executor = ctx.session.getCommandExecutor();
  if (cmd && executor) {
    await handleBuiltInCommand(ctx, cmdName);
    return true;
  }

  // Unknown command — not handled
  return false;
}
