import { describe, it, expect, vi } from "vitest";
import { AgentRuntime } from "../../src/agent/runtime.js";
import { ToolRegistry } from "../../src/tools/registry.js";
import type { LlmProvider, LlmRequest, LlmResponse, LlmStreamEvent } from "../../src/llm/provider.js";

function createFakeLlm(responses: LlmResponse[]): LlmProvider {
  let callIndex = 0;
  return {
    name: "fake",
    model: "fake-1",
    async complete(request: LlmRequest): Promise<LlmResponse> {
      const resp = responses[callIndex]!;
      callIndex++;
      return resp;
    },
    async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
      const resp = responses[callIndex]!;
      callIndex++;
      if (resp.content) yield { type: "text", text: resp.content };
      for (const tc of resp.toolCalls) {
        yield { type: "tool_call_start", id: tc.id, name: tc.name };
        yield { type: "tool_call_args", id: tc.id, argsChunk: JSON.stringify(tc.args) };
        yield { type: "tool_call_end", id: tc.id };
      }
      yield { type: "done", response: resp };
    },
  };
}

describe("ToolRegistry", () => {
  it("registers and retrieves tools", () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "echo", description: "Echoes input",
      parameters: { type: "object", properties: { text: { type: "string", description: "Text to echo" } }, required: ["text"] },
      source: "local", requiresApproval: false,
      handler: async (args: Record<string, unknown>) => args["text"],
    });
    const tools = registry.getAll();
    expect(tools).toHaveLength(1);
    expect(tools[0]!.name).toBe("echo");
    expect(registry.get("echo")).toBeDefined();
  });

  it("returns tool definitions for LLM", () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "read_file", description: "Read a file",
      parameters: { type: "object", properties: { path: { type: "string", description: "File path" } }, required: ["path"] },
      source: "local", requiresApproval: false,
      handler: async () => "file contents",
    });
    const defs = registry.getToolDefinitions();
    expect(defs).toHaveLength(1);
    expect(defs[0]!.name).toBe("read_file");
    expect(defs[0]).not.toHaveProperty("handler");
  });
});

describe("AgentRuntime", () => {
  it("runs a simple conversation with no tool calls", async () => {
    const registry = new ToolRegistry();
    const llm = createFakeLlm([{
      content: "Hello! How can I help?", toolCalls: [], finishReason: "stop",
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    }]);
    const runtime = new AgentRuntime(llm, registry);
    const events: string[] = [];
    await runtime.run("Hi there", {
      onText: (text) => events.push(`text:${text}`),
      onToolCall: () => {}, onToolResult: () => {},
      onDone: () => events.push("done"),
    });
    expect(events).toContain("text:Hello! How can I help?");
    expect(events).toContain("done");
  });

  it("executes tool calls in a ReAct loop", async () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "echo", description: "Echoes input",
      parameters: { type: "object", properties: { text: { type: "string", description: "Text to echo" } }, required: ["text"] },
      source: "local", requiresApproval: false,
      handler: async (args: Record<string, unknown>) => `Echo: ${args["text"]}`,
    });
    const llm = createFakeLlm([
      { content: "Let me echo that.", toolCalls: [{ id: "tc-1", name: "echo", args: { text: "hello" } }], finishReason: "tool_calls", usage: { promptTokens: 20, completionTokens: 10, totalTokens: 30 } },
      { content: "The echo returned: Echo: hello", toolCalls: [], finishReason: "stop", usage: { promptTokens: 30, completionTokens: 10, totalTokens: 40 } },
    ]);
    const runtime = new AgentRuntime(llm, registry);
    const toolResults: unknown[] = [];
    await runtime.run("Echo hello", {
      onText: () => {}, onToolCall: () => {},
      onToolResult: (name, result) => toolResults.push({ name, result }),
      onDone: () => {},
    });
    expect(toolResults).toHaveLength(1);
    expect(toolResults[0]).toEqual({ name: "echo", result: "Echo: hello" });
  });

  it("limits loop iterations to prevent infinite loops", async () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "loop_tool", description: "Always called",
      parameters: { type: "object", properties: {}, required: [] },
      source: "local", requiresApproval: false, handler: async () => "ok",
    });
    const infiniteResponse: LlmResponse = {
      content: "", toolCalls: [{ id: "tc-inf", name: "loop_tool", args: {} }],
      finishReason: "tool_calls", usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    };
    let callCount = 0;
    const llm: LlmProvider = {
      name: "fake", model: "fake-1",
      async complete(): Promise<LlmResponse> { callCount++; return infiniteResponse; },
      async *stream(): AsyncIterable<LlmStreamEvent> { callCount++; yield { type: "done", response: infiniteResponse }; },
    };
    const runtime = new AgentRuntime(llm, registry, { maxIterations: 3 });
    await runtime.run("Loop forever", { onText: () => {}, onToolCall: () => {}, onToolResult: () => {}, onDone: () => {} });
    expect(callCount).toBeLessThanOrEqual(4);
  });

  it("handles tool execution errors gracefully", async () => {
    const registry = new ToolRegistry();
    registry.register({
      name: "fail_tool", description: "Always fails",
      parameters: { type: "object", properties: {}, required: [] },
      source: "local", requiresApproval: false,
      handler: async () => { throw new Error("Tool exploded"); },
    });
    const llm = createFakeLlm([
      { content: "", toolCalls: [{ id: "tc-fail", name: "fail_tool", args: {} }], finishReason: "tool_calls", usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } },
      { content: "Sorry, the tool failed.", toolCalls: [], finishReason: "stop", usage: { promptTokens: 20, completionTokens: 10, totalTokens: 30 } },
    ]);
    const runtime = new AgentRuntime(llm, registry);
    const toolResults: Array<{ isError: boolean }> = [];
    await runtime.run("Try the failing tool", {
      onText: () => {}, onToolCall: () => {},
      onToolResult: (_name, _result, isError) => toolResults.push({ isError }),
      onDone: () => {},
    });
    expect(toolResults).toHaveLength(1);
    expect(toolResults[0]!.isError).toBe(true);
  });
});
