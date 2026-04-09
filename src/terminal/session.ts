import { AgentRuntime, type AgentCallbacks, type AgentRuntimeOptions } from "../agent/runtime.js";
import { SessionMemory } from "./session-memory.js";
import { ProjectMemory } from "../store/project-memory.js";
import { ToolRegistry } from "../tools/registry.js";
import type { RegisteredTool } from "../tools/registry.js";
import { CommandRegistry } from "../commands/registry.js";
import { CommandExecutor, type ExecutorDeps } from "../commands/executor.js";
import { getBuiltInCommands } from "../commands/built-in/index.js";
import { createProjectContext, type ProjectContext } from "../project/index.js";
import { Keychain } from "../security/keychain.js";
import { HistoryStore } from "../store/history-store.js";
import { McpClientWrapper } from "../mcp/client.js";
import { extractFacts } from "../content/fact-extractor.js";
import { createContentWorker } from "../agent/content-worker.js";
import { createRemediationWorker } from "../agent/remediation-worker.js";
import { FRAMEWORK_RULES } from "../rules/framework-rules.js";
import { DEFAULT_MAX_ITERATIONS, DEFAULT_TEMPERATURE, DEFAULT_MAX_TOKENS, MAX_CONSECUTIVE_ERRORS } from "../rules/constants.js";
import { GeminiProvider } from "../llm/gemini.js";
import { AnthropicProvider } from "../llm/anthropic.js";
import { OpenAIProvider } from "../llm/openai.js";
import type { LlmProvider } from "../llm/provider.js";
import type { GlobalDb } from "../store/db.js";
import type { TerminalMessage } from "./stream-adapter.js";
import { loadProjectConfig, saveProjectConfig } from "./config/project-config.js";
import { loadGlobalConfig, saveGlobalConfig } from "./config/global-config.js";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const MCP_SERVER_URL = "https://innotekseoai.com/api/mcp/sse";

/** Retry an async function with exponential backoff. */
async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { retries?: number; delayMs?: number; label?: string } = {},
): Promise<T> {
  const { retries = 2, delayMs = 1000, label = "operation" } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        const wait = delayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }
  throw lastErr;
}

export { withRetry };

/**
 * Core system prompt — tool usage and structural rules only.
 * Content/SEO rules come from project skill files (seo.md, CLAUDE.md, INNOTEKSEO.md).
 */
const TERMINAL_SYSTEM_PROMPT = `You are InnotekSEO Terminal, an AI assistant that helps business users audit, fix, and generate SEO-optimized content for their websites.

GENERAL RULES:
- Use relative paths from the project root (e.g., "src/pages/about.astro"), NOT absolute paths.
- Do NOT prefix paths with "web/" or any parent directory. The project root IS the working directory.
- When fixing multiple pages, process ALL of them without asking for confirmation.
- After making changes, provide a clear SUMMARY of what changed.
- Be concise and action-oriented.

TOOL USAGE:
- Use edit_file to modify existing files (surgical search-and-replace). NEVER use write_file on existing files.
- ALWAYS read_file BEFORE edit_file.
- Use ONE edit_file call per file covering ALL changes in that file.
- The edit_file and write_file tools validate output automatically (JSON-LD, syntax, etc). Fix any errors they report.
- Use run_shell for build verification. Just run "npm run build" directly — do NOT use "cd" commands, you are already in the project root.

EDITING DISCIPLINE:
- Copy strings EXACTLY from source. Do NOT rewrite, expand, or SEO-optimize the user's content.
- When a jsonLd object has its own description that differs from the layout description, leave it as-is.
- When executing /act with a remediation-instructions.md file:
  * ONLY make the numbered changes listed in that file — nothing else
  * Use the Before/After code blocks VERBATIM as edit_file old_text/new_text
  * Do NOT change H1 titles, schemas, or content unless the instruction file says to
  * Do NOT add data (phone numbers, addresses, prices) that isn't in the instruction file
  * If a change fails, retry with re-read — do NOT substitute a different change
- Apply ALL listed changes without stopping. Output a single summary at the end.

PERSISTENCE (what survives across sessions):
- /model and /settings changes save automatically to project config.
- API keys are stored encrypted. MCP tools auto-connect on startup if a key is stored.
- Audit findings, issue patterns, and preferences persist in the project database.
- Session memory (findings, pending items) is saved and restored on session resume.
- When the user asks to "remember" or "save" a preference, tell them to use /remember <preference>.
- You CAN persist settings and preferences. Always confirm what was saved.

STRUCTURAL RULES:`;

export class TerminalSession {
  private projectDir: string;
  private globalDb: GlobalDb;
  private projectContext: ProjectContext | null = null;
  private toolRegistry: ToolRegistry;
  private cmdRegistry: CommandRegistry;
  private cmdExecutor: CommandExecutor | null = null;
  private agent: AgentRuntime | null = null;
  private historyStore: HistoryStore | null = null;
  private llmProvider: LlmProvider | null = null;
  private conversationId: string | null = null;
  private mcpClient: McpClientWrapper | null = null;
  private contentWorker: AgentRuntime | null = null;
  private sessionData = new Map<string, string>();
  private siteIdentityCache: string | null = null;
  private projectMemory: ProjectMemory | null = null;
  memory = new SessionMemory();

  constructor(projectDir: string, globalDb: GlobalDb) {
    this.projectDir = projectDir;
    this.globalDb = globalDb;
    this.toolRegistry = new ToolRegistry();
    this.cmdRegistry = new CommandRegistry();
  }

  async init(): Promise<void> {
    for (const cmd of getBuiltInCommands()) {
      this.cmdRegistry.register(cmd);
    }

    const projectName = path.basename(this.projectDir);
    this.projectContext = await createProjectContext(this.projectDir, projectName);

    if (this.projectContext) {
      for (const tool of this.projectContext.tools) {
        this.toolRegistry.register(tool);
      }
      this.historyStore = new HistoryStore(this.projectContext.db);
      this.projectMemory = new ProjectMemory(this.projectContext.db);
    }

    // Connect MCP (non-blocking — tools work without it)
    await this.connectMcp();
  }

  private lastMcpError: string | null = null;

  async setInnotekseoKeyAndConnect(apiKey: string): Promise<{ ok: boolean; error?: string }> {
    const keychain = new Keychain(this.globalDb);
    await keychain.setApiKey("innotekseo", apiKey);
    // Remove old MCP tools if reconnecting
    for (const tool of this.toolRegistry.getAll()) {
      if (tool.source === "mcp") this.toolRegistry.remove(tool.name);
    }
    this.mcpClient = null;
    this.lastMcpError = null;
    await this.connectMcp();
    if ((this.mcpClient as McpClientWrapper | null)?.isConnected()) {
      return { ok: true };
    }
    return { ok: false, error: this.lastMcpError ?? "Unknown connection error" };
  }

  async connectMcp(): Promise<void> {
    try {
      const keychain = new Keychain(this.globalDb);
      const mcpKey = await keychain.getApiKey("innotekseo");
      if (!mcpKey) {
        this.lastMcpError = "No innotekseo API key stored";
        return;
      }

      this.mcpClient = new McpClientWrapper(MCP_SERVER_URL, mcpKey);
      await withRetry(
        () => this.mcpClient!.connect(),
        { retries: 2, delayMs: 2000, label: "MCP connect" },
      );

      // Register MCP tools in the tool registry
      // Use arrow function referencing `this` so reconnect can update the client
      for (const toolDef of this.mcpClient.getToolDefinitions()) {
        const session = this;
        const registeredTool: RegisteredTool = {
          name: toolDef.name,
          description: toolDef.description,
          parameters: toolDef.parameters,
          source: "mcp",
          requiresApproval: false,
          handler: async (args) => {
            // Auto-reconnect if connection was lost
            if (!session.mcpClient?.isConnected()) {
              try {
                await session.connectMcp();
              } catch { /* reconnect failed — will throw below */ }
            }
            if (!session.mcpClient?.isConnected()) {
              throw new Error("MCP not connected. Use /connect <key> to reconnect.");
            }
            const result = await withRetry(
              () => session.mcpClient!.callTool(toolDef.name, args),
              { retries: 2, delayMs: 1500, label: toolDef.name },
            );
            // Unwrap MCP response envelope — extract text content
            const r = result as { content?: Array<{ type?: string; text?: string }>; isError?: boolean } | null;
            if (r?.isError) {
              const errText = r.content?.filter((c) => c.type === "text").map((c) => c.text).join("\n") ?? "MCP tool error";
              throw new Error(errText);
            }
            if (r?.content && Array.isArray(r.content)) {
              return r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
            }
            return result;
          },
        };
        this.toolRegistry.register(registeredTool);
      }
      this.lastMcpError = null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastMcpError = msg;
      this.mcpClient = null;
    }
  }

  async initLlm(provider: string, model: string, envApiKey?: string): Promise<boolean> {
    let apiKey = envApiKey;
    if (!apiKey) {
      const keychain = new Keychain(this.globalDb);
      apiKey = await keychain.getApiKey(provider) ?? undefined;
    }
    if (!apiKey) return false;

    switch (provider) {
      case "gemini":
        this.llmProvider = new GeminiProvider(apiKey, model);
        break;
      case "anthropic":
        this.llmProvider = new AnthropicProvider(apiKey, model);
        break;
      case "openai":
        this.llmProvider = new OpenAIProvider(apiKey, model);
        break;
      default:
        return false;
    }

    const framework = this.projectContext?.detection.framework ?? "";
    const frameworkRules = FRAMEWORK_RULES[framework] ?? "";
    const basePrompt = TERMINAL_SYSTEM_PROMPT + frameworkRules;
    const systemPrompt = this.projectContext
      ? `${basePrompt}\n\n## Project Context\n${this.projectContext.contextMap}`
      : basePrompt;

    const options: AgentRuntimeOptions = {
      maxIterations: DEFAULT_MAX_ITERATIONS,
      systemPrompt,
      temperature: DEFAULT_TEMPERATURE,
      maxTokens: DEFAULT_MAX_TOKENS,
    };

    this.agent = new AgentRuntime(this.llmProvider, this.toolRegistry, options);

    this.cmdExecutor = new CommandExecutor({
      toolRegistry: this.toolRegistry,
      agentRuntime: this.agent,
      projectConfig: {
        liveUrl: "",
        name: path.basename(this.projectDir),
      },
    });

    // Create content worker agent + delegate tool
    this.initContentWorker();
    this.registerDelegateContentTool();

    return true;
  }

  private registerDelegateContentTool(): void {
    // Remove old registration if re-initializing
    this.toolRegistry.remove("delegate_content");

    const session = this;
    this.toolRegistry.register({
      name: "delegate_content",
      description: "Delegate content generation to the content specialist worker agent. Use for blog posts, page content, product descriptions, and any new content creation. The worker has access to the project's fact library and SEO skills.",
      parameters: {
        type: "object",
        properties: {
          task: { type: "string", description: "What to write — be specific about topic, format, and target page path" },
          outputPath: { type: "string", description: "Optional: target file path for the content" },
        },
        required: ["task"],
      },
      source: "local",
      requiresApproval: false,
      handler: async (args) => {
        const task = args["task"] as string;
        const outputPath = args["outputPath"] as string | undefined;
        const prompt = outputPath
          ? `${task}\n\nWrite the output to: ${outputPath}`
          : task;

        let result = "";
        const toolLog: string[] = [];
        await session.runContentWorker(prompt, {
          onText: (text) => { result += text; },
          onToolCall: (name, callArgs) => { toolLog.push(`→ ${name}(${(callArgs as any)?.path || ""})`); },
          onToolResult: (name, res, isErr) => { toolLog.push(`  ${isErr ? "✗" : "✓"} ${name}`); },
          onDone: () => {},
        });

        const summary = toolLog.length > 0 ? "\n\nWorker actions:\n" + toolLog.join("\n") : "";
        return (result || "(Content worker completed)") + summary;
      },
    });
  }

  private initContentWorker(): void {
    if (!this.llmProvider) return;
    const projectConfig = loadProjectConfig(this.projectDir);
    const brandName = projectConfig.brandName || projectConfig.projectName || path.basename(this.projectDir);

    // Load skills and facts for worker context
    const skillFiles = this.readContextFiles();
    const skills = skillFiles.map((f) => `## ${f.label}\n\n${f.content}`).join("\n\n---\n\n");
    const factsData = this.loadFacts();
    const facts = factsData
      ? factsData.facts.slice(0, 50).map((f) => `- ${f.type}: ${f.value} (from ${f.source})`).join("\n")
      : "";

    this.contentWorker = createContentWorker(
      this.llmProvider,
      this.toolRegistry.getAll(),
      { facts, skills, brandName, framework: this.projectContext?.detection.framework ?? "html", projectDir: this.projectDir },
    );
  }

  /** Switch the LLM model mid-session. Preserves conversation history. */
  async switchModel(provider: string, model: string): Promise<{ ok: boolean; error?: string }> {
    const keychain = new Keychain(this.globalDb);
    const apiKey = await keychain.getApiKey(provider) ?? undefined;
    if (!apiKey) return { ok: false, error: `No API key stored for ${provider}. Use /connect or set the env var.` };

    try {
      switch (provider) {
        case "gemini":
          this.llmProvider = new GeminiProvider(apiKey, model);
          break;
        case "anthropic":
          this.llmProvider = new AnthropicProvider(apiKey, model);
          break;
        case "openai":
          this.llmProvider = new OpenAIProvider(apiKey, model);
          break;
        default:
          return { ok: false, error: `Unknown provider: ${provider}` };
      }

      // Rebuild agent runtime with new provider, keeping conversation history
      const oldHistory = this.agent?.getHistory() ?? [];
      const framework = this.projectContext?.detection.framework ?? "";
      const frameworkRules = FRAMEWORK_RULES[framework] ?? "";
      const basePrompt = TERMINAL_SYSTEM_PROMPT + frameworkRules;
      const systemPrompt = this.projectContext
        ? `${basePrompt}\n\n## Project Context\n${this.projectContext.contextMap}`
        : basePrompt;
      this.agent = new AgentRuntime(this.llmProvider, this.toolRegistry, {
        maxIterations: DEFAULT_MAX_ITERATIONS,
        systemPrompt,
        temperature: DEFAULT_TEMPERATURE,
        maxTokens: DEFAULT_MAX_TOKENS,
      });
      // Restore conversation history preserving original roles
      this.agent.restoreHistory(oldHistory);
      this.loadContextFiles();

      this.cmdExecutor = new CommandExecutor({
        toolRegistry: this.toolRegistry,
        agentRuntime: this.agent,
        projectConfig: {
          liveUrl: this.getLiveUrl(),
          name: path.basename(this.projectDir),
        },
      });

      // Persist model choice to config files
      try {
        const gc = loadGlobalConfig(os.homedir());
        gc.provider = provider as "gemini" | "anthropic" | "openai";
        gc.model = model;
        saveGlobalConfig(os.homedir(), gc);
        const pc = loadProjectConfig(this.projectDir);
        pc.model = model;
        saveProjectConfig(this.projectDir, pc);
      } catch { /* config save failed — non-critical */ }

      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async runAgent(message: string, callbacks: AgentCallbacks): Promise<void> {
    if (!this.agent) throw new Error("Agent not initialized. Call initLlm() first.");
    // Inject session memory so agent knows what happened this session
    const memoryContext = this.memory.formatForAgent();
    if (memoryContext) {
      this.agent.addContext(memoryContext);
    }
    await this.agent.run(message, callbacks);
  }

  /** Run a fresh agent with clean conversation history (no accumulated session context). */
  async runAgentFresh(message: string, callbacks: AgentCallbacks): Promise<void> {
    if (!this.llmProvider) throw new Error("LLM not initialized");
    const agent = new AgentRuntime(this.llmProvider, this.toolRegistry, {
      maxIterations: DEFAULT_MAX_ITERATIONS,
      temperature: DEFAULT_TEMPERATURE,
      maxTokens: DEFAULT_MAX_TOKENS,
    });
    // Copy only system context (skills, project info), not conversation history
    if (this.agent) {
      for (const msg of this.agent.getHistory()) {
        if (msg.role === "system") agent.addContext(msg.content);
      }
    }
    // Inject session memory so fresh agent knows what happened this session
    const memoryContext = this.memory.formatForAgent();
    if (memoryContext) agent.addContext(memoryContext);
    await agent.run(message, callbacks);
  }

  /** Run agent with read-only tools only (scan, read, list, search). No edits allowed. */
  async runAgentReadOnly(message: string, callbacks: AgentCallbacks): Promise<void> {
    if (!this.llmProvider) throw new Error("LLM not initialized");
    const READ_ONLY = new Set(["read_file", "list_files", "search_files", "scan_project", "find_file"]);
    const readOnlyRegistry = new ToolRegistry();
    for (const tool of this.toolRegistry.getAll()) {
      if (READ_ONLY.has(tool.name)) {
        readOnlyRegistry.register(tool);
      }
    }
    const agent = new AgentRuntime(this.llmProvider, readOnlyRegistry, {
      maxIterations: 30,
      temperature: 0.7,
      maxTokens: 8192,
    });
    // Load context from main agent if available
    if (this.agent) {
      const history = this.agent.getHistory();
      const systemMsgs = history.filter((m) => m.role === "system");
      for (const msg of systemMsgs) {
        agent.addContext(msg.content);
      }
    }
    await agent.run(message, callbacks);
  }

  /** Run the content worker agent — specialized for content generation. */
  async runContentWorker(prompt: string, callbacks: AgentCallbacks): Promise<string> {
    // Re-create worker fresh for each task (isolated conversation)
    this.initContentWorker();
    if (!this.contentWorker) throw new Error("Content worker not initialized");

    let output = "";
    const wrappedCallbacks: AgentCallbacks = {
      onText: (text) => { output += text; callbacks.onText(text); },
      onToolCall: callbacks.onToolCall,
      onToolResult: callbacks.onToolResult,
      onDone: callbacks.onDone,
      onUsage: callbacks.onUsage,
    };
    await this.contentWorker.run(prompt, wrappedCallbacks);
    return output;
  }

  /**
   * Run content worker with analysis context and site identity.
   * Used by /act Phase 2+3 and /write after analysis.
   */
  async runContentWorkerWithContext(
    prompt: string,
    analysisContext: string,
    callbacks: AgentCallbacks,
  ): Promise<string> {
    if (!this.llmProvider) throw new Error("LLM not initialized");

    // Build site identity on first call, cache for session
    if (!this.siteIdentityCache) {
      const { buildSiteIdentity, formatSiteIdentityContext } = await import("../agent/site-identity.js");
      const projectConfig = loadProjectConfig(this.projectDir);
      const brandName = projectConfig.brandName || projectConfig.projectName || path.basename(this.projectDir);
      const identity = buildSiteIdentity(this.projectDir, brandName);
      this.siteIdentityCache = formatSiteIdentityContext(identity);
    }

    const projectConfig = loadProjectConfig(this.projectDir);
    const brandName = projectConfig.brandName || projectConfig.projectName || path.basename(this.projectDir);
    const skills = this.getLoadedSkills().join(", ");
    const factsData = this.loadFactsRaw();

    const worker = createContentWorker(
      this.llmProvider,
      this.toolRegistry.getAll(),
      {
        facts: factsData,
        skills,
        brandName,
        framework: this.projectContext?.detection.framework ?? "html",
        projectDir: this.projectDir,
        analysisContext,
        siteIdentityContext: this.siteIdentityCache,
      },
    );

    let output = "";
    const wrappedCallbacks: AgentCallbacks = {
      onText: (text) => { output += text; callbacks.onText(text); },
      onToolCall: callbacks.onToolCall,
      onToolResult: callbacks.onToolResult,
      onDone: callbacks.onDone,
      onUsage: callbacks.onUsage,
      onApproval: callbacks.onApproval,
    };
    await worker.run(prompt, wrappedCallbacks);
    return output;
  }

  /** Run a remediation worker — strictly follows instruction files. */
  async runRemediationWorker(prompt: string, callbacks: AgentCallbacks): Promise<void> {
    if (!this.llmProvider) throw new Error("LLM not initialized");
    const worker = createRemediationWorker(this.llmProvider, this.toolRegistry.getAll());
    await worker.run(prompt, callbacks);
  }

  hasContentWorker(): boolean { return this.contentWorker !== null; }

  /** Call an MCP tool directly (bypasses the agent). Retries up to 2 times. Returns the raw MCP response (caller should use extractMcpText/isMcpError). */
  async callMcpTool(toolName: string, args: Record<string, unknown>): Promise<unknown | null> {
    // Auto-reconnect if connection dropped
    if (!this.mcpClient?.isConnected()) {
      try { await this.connectMcp(); } catch { /* reconnect failed */ }
    }
    if (!this.mcpClient?.isConnected()) return null;
    return withRetry(
      () => this.mcpClient!.callTool(toolName, args),
      { retries: 2, delayMs: 1500, label: toolName },
    );
  }

  /** Save a remediation plan to the project's .innotekseo directory. */
  saveRemediationPlan(content: string, filename: string = "remediation-plan.md"): string {
    const dir = path.join(this.projectDir, ".innotekseo");
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, filename);
    fs.writeFileSync(filePath, content, "utf-8");
    return filePath;
  }

  /** Read a saved remediation plan. Returns null if not found. */
  readRemediationPlan(filename: string = "remediation-plan.md"): string | null {
    const filePath = path.join(this.projectDir, ".innotekseo", filename);
    try { return fs.readFileSync(filePath, "utf-8"); } catch { return null; }
  }

  // --- Analysis ID caching ---

  saveAnalysisCache(analysisId: string, url: string): void {
    const dir = path.join(this.projectDir, ".innotekseo");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "analysis.json"), JSON.stringify({
      analysisId, url, timestamp: Date.now(),
    }, null, 2), "utf-8");
  }

  loadAnalysisCache(): { analysisId: string; url: string; timestamp: number } | null {
    try {
      const raw = fs.readFileSync(path.join(this.projectDir, ".innotekseo", "analysis.json"), "utf-8");
      const data = JSON.parse(raw) as { analysisId: string; url: string; timestamp: number };
      // Expire after 24 hours
      if (Date.now() - data.timestamp > 24 * 60 * 60 * 1000) return null;
      return data;
    } catch { return null; }
  }

  getAnalysisId(): string | null {
    return this.loadAnalysisCache()?.analysisId ?? null;
  }

  // --- Session state (in-memory, for command handoff) ---

  setSessionData(key: string, value: string): void {
    this.sessionData.set(key, value);
  }

  getSessionData(key: string): string | null {
    return this.sessionData.get(key) ?? null;
  }

  // --- Fact library ---

  saveFacts(facts: Array<{ type: string; value: string; source: string; context: string }>): void {
    const dir = path.join(this.projectDir, ".innotekseo");
    fs.mkdirSync(dir, { recursive: true });
    const library = {
      brandName: loadProjectConfig(this.projectDir).brandName || loadProjectConfig(this.projectDir).projectName,
      facts,
      extractedAt: Date.now(),
    };
    fs.writeFileSync(path.join(dir, "facts.json"), JSON.stringify(library, null, 2), "utf-8");
  }

  loadFacts(): { brandName: string; facts: Array<{ type: string; value: string; source: string; context: string }> } | null {
    try {
      const raw = fs.readFileSync(path.join(this.projectDir, ".innotekseo", "facts.json"), "utf-8");
      return JSON.parse(raw);
    } catch { return null; }
  }

  /** Load facts as a formatted string for content worker context. */
  loadFactsRaw(): string {
    const data = this.loadFacts();
    if (!data || !data.facts || data.facts.length === 0) return "";
    return data.facts.slice(0, 50).map((f) => `- ${f.type}: ${f.value} (from ${f.source})`).join("\n");
  }

  /** Extract facts from project pages and cache to .innotekseo/facts.json */
  async extractAndCacheFacts(): Promise<number> {
    if (!this.projectContext) return 0;
    const adapter = this.projectContext.adapter;
    const pages = await adapter.getPages();
    const allFacts: Array<{ type: string; value: string; source: string; context: string }> = [];

    // Read up to 20 pages
    for (const page of pages.slice(0, 20)) {
      try {
        const content = fs.readFileSync(path.join(this.projectDir, page.path), "utf-8");
        const facts = extractFacts(content, page.path);
        allFacts.push(...facts);
      } catch { /* skip unreadable */ }
    }

    if (allFacts.length > 0) {
      this.saveFacts(allFacts);
    }
    return allFacts.length;
  }

  /** Remove stale remediation files from a previous session. */
  cleanRemediationFiles(): void {
    const dir = path.join(this.projectDir, ".innotekseo");
    const staleFiles = [
      "remediation-instructions.md",
      "remediation-plan.md",
      "competitor-research.json",
      "geo-audit.json",
      "last-plan.txt",
    ];
    for (const file of staleFiles) {
      try { fs.unlinkSync(path.join(dir, file)); } catch { /* not found — ok */ }
    }
  }

  /** Save session memory to disk so it survives terminal restart. */
  saveSessionMemory(): void {
    try {
      const dir = path.join(this.projectDir, ".innotekseo");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "session-memory.json"), this.memory.serialize(), "utf-8");
    } catch { /* non-critical */ }
  }

  /** Load session memory from disk (call on session resume). */
  loadSessionMemory(): void {
    try {
      const raw = fs.readFileSync(path.join(this.projectDir, ".innotekseo", "session-memory.json"), "utf-8");
      this.memory = SessionMemory.deserialize(raw);
    } catch { /* no saved memory — start fresh */ }
  }

  getLiveUrl(): string {
    let url = loadProjectConfig(this.projectDir).liveUrl ?? "";
    if (url && !url.startsWith("http")) url = "https://" + url;
    return url;
  }

  setLiveUrl(url: string): void {
    const config = loadProjectConfig(this.projectDir);
    config.liveUrl = url.replace(/^https?:\/\//, "");
    saveProjectConfig(this.projectDir, config);
  }

  getAgent(): AgentRuntime | null { return this.agent; }
  getProjectDir(): string { return this.projectDir; }
  hasAgent(): boolean { return this.agent !== null; }
  hasMcp(): boolean { return this.mcpClient?.isConnected() ?? false; }
  getFramework(): string | null { return this.projectContext?.detection.framework ?? null; }
  getToolCount(): number { return this.toolRegistry.getAll().length; }
  getMcpToolCount(): number { return this.toolRegistry.getAll().filter((t) => t.source === "mcp").length; }
  getCommandCount(): number { return this.cmdRegistry.getAll().length; }
  getCommandRegistry(): CommandRegistry { return this.cmdRegistry; }
  getCommandExecutor(): CommandExecutor | null { return this.cmdExecutor; }
  getHistoryStore(): HistoryStore | null { return this.historyStore; }
  getProjectContext(): ProjectContext | null { return this.projectContext; }
  getProviderName(): string { return this.llmProvider?.name ?? "none"; }
  getModelName(): string { return this.llmProvider?.model ?? "none"; }

  startConversation(title?: string): string {
    if (!this.historyStore) return "";
    const convo = this.historyStore.createConversation(title ?? "Terminal session");
    this.conversationId = convo.id;
    return convo.id;
  }

  getConversationId(): string | null { return this.conversationId; }

  getRecentConversations() {
    if (!this.historyStore) return [];
    return this.historyStore.listConversations();
  }

  resumeConversation(id: string): TerminalMessage[] {
    if (!this.historyStore) return [];
    this.conversationId = id;
    const rows = this.historyStore.getMessages(id);
    return rows.map((r) => ({
      id: r.id,
      role: r.role as TerminalMessage["role"],
      content: r.content,
      toolName: r.toolName ?? undefined,
      toolArgs: r.toolArgs ? JSON.parse(r.toolArgs) : undefined,
      timestamp: r.timestamp,
    }));
  }

  saveMessage(role: string, content: string, toolName?: string, toolArgs?: string): void {
    if (!this.historyStore || !this.conversationId) return;
    this.historyStore.addMessage(this.conversationId, {
      role,
      content,
      toolName,
      toolArgs: toolArgs ? JSON.parse(toolArgs) : undefined,
    });
  }

  /** Read all project context and skill files. */
  readContextFiles(): Array<{ label: string; content: string }> {
    const files: Array<{ label: string; content: string }> = [];
    const loaded = new Set<string>();

    const tryRead = (filePath: string, label: string) => {
      try {
        const resolved = path.resolve(filePath);
        if (loaded.has(resolved)) return; // deduplicate
        const content = fs.readFileSync(resolved, "utf-8");
        if (content.trim()) {
          files.push({ label, content });
          loaded.add(resolved);
        }
      } catch { /* missing — ok */ }
    };

    // Global user instructions
    tryRead(path.join(os.homedir(), ".innotekseo", "INNOTEKSEO.md"), "Global Instructions");

    // Project-level instruction file
    tryRead(path.join(this.projectDir, ".innotekseo", "INNOTEKSEO.md"), "Project Instructions");

    // Project skill files — check project dir and parent (monorepos often have them at root)
    const searchDirs = [this.projectDir, path.dirname(this.projectDir)];
    for (const dir of searchDirs) {
      tryRead(path.join(dir, "seo.md"), "SEO & GEO Skills (seo.md)");
      tryRead(path.join(dir, "CLAUDE.md"), "Project Context (CLAUDE.md)");
    }

    // Custom skills directory
    const skillsDir = path.join(this.projectDir, ".innotekseo", "skills");
    try {
      const entries = fs.readdirSync(skillsDir);
      for (const entry of entries) {
        if (entry.endsWith(".md")) {
          tryRead(path.join(skillsDir, entry), `Skill: ${entry}`);
        }
      }
    } catch { /* no skills dir — ok */ }

    // Load saved preferences
    tryRead(path.join(this.projectDir, ".innotekseo", "preferences.md"), "User Preferences");

    return files;
  }

  loadContextFiles(): void {
    if (!this.agent) return;
    const files = this.readContextFiles();
    for (const { label, content } of files) {
      this.agent.addContext(`## ${label}\n\n${content}`);
    }
    // Inject cached facts if available
    const facts = this.loadFacts();
    if (facts && facts.facts.length > 0) {
      const factLines = facts.facts.slice(0, 50).map((f) => `- ${f.type}: ${f.value} (from ${f.source})`);
      this.agent.addContext(`## Verified Facts Library\n\nBrand: ${facts.brandName}\nUse these facts when generating content — NEVER invent new ones.\n\n${factLines.join("\n")}`);
    }
    // Inject cached analysisId if available
    const cache = this.loadAnalysisCache();
    if (cache) {
      this.agent.addContext(`## Cached Analysis\n\nanalysisId: ${cache.analysisId}\nURL: ${cache.url}\nUse this analysisId with MCP tools (run_bulk_meta, run_bulk_schema, run_localizer) instead of re-running get_geo_audit.`);
    }
    // Inject project intelligence (audit trends, recurring issues, learned patterns)
    if (this.projectMemory) {
      const memCtx = this.projectMemory.formatForAgent(this.getLiveUrl());
      if (memCtx) this.agent.addContext(memCtx);
    }
  }

  getProjectMemory(): ProjectMemory | null { return this.projectMemory; }

  /** Record a tool outcome for project learning. */
  recordToolOutcome(toolName: string, success: boolean, durationMs?: number, error?: string): void {
    this.projectMemory?.recordToolOutcome(toolName, success, undefined, durationMs, error);
  }

  getLoadedSkills(): string[] {
    return this.readContextFiles().map((f) => f.label);
  }

  resetConversation(): void {
    this.agent?.reset();
  }
}
