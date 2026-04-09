import type { LlmProvider, LlmMessage, LlmRequest, LlmResponse } from "../llm/provider.js";
import type { ToolRegistry } from "../tools/registry.js";
import { ContextManager } from "./context.js";
import { MAX_CONSECUTIVE_ERRORS, DEFAULT_MAX_ITERATIONS, DEFAULT_TEMPERATURE, DEFAULT_MAX_TOKENS } from "../rules/constants.js";

export interface AgentCallbacks {
  onText: (text: string) => void;
  onToolCall: (name: string, args: Record<string, unknown>) => void;
  onToolResult: (name: string, result: unknown, isError: boolean) => void;
  onDone: () => void;
  onUsage?: (usage: { promptTokens: number; completionTokens: number; totalTokens: number }) => void;
  /** Called before executing a tool. Return "allow" to proceed, "deny" to skip. */
  onApproval?: (name: string, args: Record<string, unknown>) => Promise<"allow" | "deny">;
}

export interface AgentRuntimeOptions {
  maxIterations?: number;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

const DEFAULT_SYSTEM_PROMPT = `You are InnotekSEO Console, an AI assistant that helps users audit, fix, and generate SEO-optimized content for their websites. You have access to tools for reading/writing files, running GEO audits, generating meta tags, creating schemas, and managing git. Use tools when needed to accomplish the user's request. Be concise and action-oriented.`;

export class AgentRuntime {
  private llm: LlmProvider;
  private registry: ToolRegistry;
  private maxIterations: number;
  private systemPrompt: string;
  private temperature: number;
  private maxTokens: number;
  private conversationHistory: LlmMessage[] = [];
  private contextManager = new ContextManager();

  constructor(llm: LlmProvider, registry: ToolRegistry, options: AgentRuntimeOptions = {}) {
    this.llm = llm;
    this.registry = registry;
    this.maxIterations = options.maxIterations ?? DEFAULT_MAX_ITERATIONS;
    this.systemPrompt = options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;
    this.temperature = options.temperature ?? DEFAULT_TEMPERATURE;
    this.maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
  }

  async run(userMessage: string, callbacks: AgentCallbacks): Promise<void> {
    if (this.conversationHistory.length === 0) {
      this.conversationHistory.push({ role: "system", content: this.systemPrompt });
    }
    this.conversationHistory.push({ role: "user", content: userMessage });

    const tools = this.registry.getToolDefinitions();
    let iterations = 0;
    let consecutiveErrors = 0;

    while (iterations < this.maxIterations) {
      iterations++;
      // Trim conversation to fit context window before each LLM call
      this.conversationHistory = this.contextManager.trimToFit(this.conversationHistory);

      const request: LlmRequest = {
        messages: this.conversationHistory,
        tools: tools.length > 0 ? tools : undefined,
        temperature: this.temperature,
        maxTokens: this.maxTokens,
      };

      // Use streaming for real-time text display, fall back to complete() on error
      const response = await this.streamWithFallback(request, callbacks);

      callbacks.onUsage?.(response.usage);

      if (response.content) {
        this.conversationHistory.push({ role: "assistant", content: response.content });
      }

      if (response.toolCalls.length === 0) break;

      let hadAnySuccess = false;
      let hadRealError = false;
      for (const toolCall of response.toolCalls) {
        callbacks.onToolCall(toolCall.name, toolCall.args);

        // Catch hallucinated tool names — guide the agent instead of counting as error
        if (!this.registry.has(toolCall.name)) {
          const available = this.registry.getAll().map((t) => t.name).join(", ");
          const correction = `Tool "${toolCall.name}" does not exist. Available tools: ${available}. Use one of these instead.`;
          callbacks.onToolResult(toolCall.name, correction, true);
          this.conversationHistory.push({
            role: "tool",
            content: correction,
            toolCallId: toolCall.id,
            toolName: toolCall.name,
          });
          continue; // Don't count as consecutive error — agent can self-correct
        }

        // Request approval if callback provided
        if (callbacks.onApproval) {
          const decision = await callbacks.onApproval(toolCall.name, toolCall.args);
          if (decision === "deny") {
            const denied = "Tool call denied by user.";
            callbacks.onToolResult(toolCall.name, denied, true);
            this.conversationHistory.push({
              role: "tool", content: denied,
              toolCallId: toolCall.id, toolName: toolCall.name,
            });
            continue;
          }
        }

        await new Promise((r) => setTimeout(r, 50));
        const { result, isError } = await this.registry.execute(toolCall.name, toolCall.args);
        callbacks.onToolResult(toolCall.name, result, isError);
        if (!isError) {
          hadAnySuccess = true;
        } else {
          // Only count non-recoverable errors (not file-not-found which agents can self-correct)
          const errStr = String(result);
          if (!errStr.includes("ENOENT") && !errStr.includes("not found") && !errStr.includes("old_text not found")) {
            hadRealError = true;
          }
        }
        this.conversationHistory.push({
          role: "tool",
          content: typeof result === "string" ? result : JSON.stringify(result),
          toolCallId: toolCall.id,
          toolName: toolCall.name,
        });
      }

      // Prevent token-burning loops: only count if ALL tools in this iteration failed
      if (hadRealError && !hadAnySuccess) {
        consecutiveErrors++;
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          callbacks.onText(`\n\n⚠️ ${MAX_CONSECUTIVE_ERRORS} consecutive iterations with only failures. Stopping to prevent wasting tokens. Review the errors above and try a different approach.`);
          break;
        }
      } else if (hadAnySuccess) {
        consecutiveErrors = 0;
      }
    }

    // If we hit the iteration limit, tell the user
    if (iterations >= this.maxIterations) {
      callbacks.onText(`\n\n⚠️ Reached the maximum number of steps (${this.maxIterations}). Some work may be incomplete. Run the command again to continue where I left off.`);
    }

    callbacks.onDone();
  }

  /**
   * Detect if streaming text is stuck in a repetitive loop.
   * Returns true if the last portion of text repeats the same phrase 5+ times.
   */
  private isRepetitiveText(text: string): boolean {
    if (text.length < 200) return false;
    // Check last 500 chars for repeating patterns
    const tail = text.slice(-500);
    // Find a repeating phrase of 20-100 chars
    for (let phraseLen = 20; phraseLen <= 100; phraseLen += 10) {
      const phrase = tail.slice(-phraseLen);
      let count = 0;
      let pos = tail.length - phraseLen;
      while (pos >= 0) {
        if (tail.slice(pos, pos + phraseLen) === phrase) {
          count++;
          pos -= phraseLen;
        } else {
          break;
        }
      }
      if (count >= 4) return true;
    }
    return false;
  }

  /**
   * Stream LLM response for real-time text display.
   * Falls back to complete() if streaming fails.
   * Detects and aborts degenerate repetition loops.
   */
  private async streamWithFallback(request: LlmRequest, callbacks: AgentCallbacks): Promise<LlmResponse> {
    try {
      let response: LlmResponse | null = null;
      let textContent = "";
      for await (const event of this.llm.stream(request)) {
        if (event.type === "text") {
          textContent += event.text;
          callbacks.onText(event.text);
          // Detect degenerate repetition loop and abort
          if (textContent.length > 500 && textContent.length % 200 === 0 && this.isRepetitiveText(textContent)) {
            callbacks.onText("\n\n⚠️ Detected repetitive output. Stopping to prevent token waste.");
            // Return what we have as a final response
            return {
              content: textContent,
              toolCalls: [],
              finishReason: "stop",
              usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
            };
          }
        } else if (event.type === "done") {
          response = event.response;
          if (!textContent && response.content) {
            callbacks.onText(response.content);
          }
        }
      }
      if (response) return response;
    } catch {
      // Streaming failed — fall back to complete()
    }

    const response = await this.completeWithRetry(request);
    if (response.content) {
      callbacks.onText(response.content);
    }
    return response;
  }

  private async completeWithRetry(request: LlmRequest, retries = 2): Promise<LlmResponse> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await this.llm.complete(request);
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        // Don't retry on auth errors or invalid request
        if (msg.includes("401") || msg.includes("403") || msg.includes("INVALID_ARGUMENT")) throw err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt)));
        }
      }
    }
    throw lastErr;
  }

  reset(): void { this.conversationHistory = []; }
  getHistory(): LlmMessage[] { return [...this.conversationHistory]; }
  addContext(context: string): void { this.conversationHistory.push({ role: "system", content: context }); }
  /** Restore full message history preserving original roles. */
  restoreHistory(messages: LlmMessage[]): void {
    for (const msg of messages) {
      this.conversationHistory.push({ ...msg });
    }
  }
}
