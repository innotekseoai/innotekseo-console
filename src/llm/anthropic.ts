import Anthropic from "@anthropic-ai/sdk";
import type { LlmProvider, LlmRequest, LlmResponse, LlmStreamEvent, NormalizedToolCall } from "./provider.js";
import { toAnthropicTool } from "./tool-schema.js";

export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic";
  readonly model: string;
  private client: Anthropic;

  constructor(apiKey: string, model: string = "claude-sonnet-4-20250514") {
    this.model = model;
    this.client = new Anthropic({ apiKey });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const system = request.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n");
    const anthropicMessages = request.messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        if (m.role === "tool") {
          return {
            role: "user" as const,
            content: [{ type: "tool_result" as const, tool_use_id: m.toolCallId ?? "", content: m.content }],
          };
        }
        return { role: m.role as "user" | "assistant", content: m.content };
      });
    const tools = request.tools?.map(toAnthropicTool) ?? [];

    const response = await this.client.messages.create({
      model: this.model,
      system: system || undefined,
      messages: anthropicMessages,
      tools: tools.length > 0 ? tools : undefined,
      max_tokens: request.maxTokens ?? 4096,
      temperature: request.temperature,
    });

    const toolCalls: NormalizedToolCall[] = [];
    let textContent = "";
    for (const block of response.content) {
      if (block.type === "text") textContent += block.text;
      else if (block.type === "tool_use") {
        toolCalls.push({ id: block.id, name: block.name, args: block.input as Record<string, unknown> });
      }
    }

    return {
      content: textContent,
      toolCalls,
      finishReason: response.stop_reason === "tool_use" ? "tool_calls" : "stop",
      usage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
        totalTokens: response.usage.input_tokens + response.usage.output_tokens,
      },
    };
  }

  async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
    const system = request.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n");
    const anthropicMessages = request.messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        if (m.role === "tool") {
          return {
            role: "user" as const,
            content: [{ type: "tool_result" as const, tool_use_id: m.toolCallId ?? "", content: m.content }],
          };
        }
        return { role: m.role as "user" | "assistant", content: m.content };
      });
    const tools = request.tools?.map(toAnthropicTool) ?? [];

    const stream = this.client.messages.stream({
      model: this.model,
      system: system || undefined,
      messages: anthropicMessages,
      tools: tools.length > 0 ? tools : undefined,
      max_tokens: request.maxTokens ?? 4096,
      temperature: request.temperature,
    });

    const toolCalls: NormalizedToolCall[] = [];
    let textContent = "";
    const toolArgBuffers = new Map<string, string>();

    for await (const event of stream) {
      if (event.type === "content_block_start") {
        const block = event.content_block;
        if (block.type === "tool_use") {
          toolArgBuffers.set(block.id, "");
          yield { type: "tool_call_start", id: block.id, name: block.name };
        }
      } else if (event.type === "content_block_delta") {
        const delta = event.delta;
        if (delta.type === "text_delta") {
          textContent += delta.text;
          yield { type: "text", text: delta.text };
        } else if (delta.type === "input_json_delta") {
          const blockId = (event as { index: number }).index?.toString() ?? "";
          // Find the tool use ID by index
          const id = [...toolArgBuffers.keys()].at(-1) ?? blockId;
          const existing = toolArgBuffers.get(id) ?? "";
          toolArgBuffers.set(id, existing + delta.partial_json);
          yield { type: "tool_call_args", id, argsChunk: delta.partial_json };
        }
      } else if (event.type === "content_block_stop") {
        // Check if this was a tool use block
        for (const [id, argsJson] of toolArgBuffers) {
          if (!toolCalls.some((tc) => tc.id === id)) {
            try {
              const args = JSON.parse(argsJson || "{}") as Record<string, unknown>;
              const name = ""; // Will be filled from content_block_start
              toolCalls.push({ id, name, args });
            } catch {
              toolCalls.push({ id, name: "", args: {} });
            }
            yield { type: "tool_call_end", id };
          }
        }
      } else if (event.type === "message_stop") {
        // Build final tool calls with names from the content blocks
        const finalMessage = await stream.finalMessage();
        const finalToolCalls: NormalizedToolCall[] = [];
        for (const block of finalMessage.content) {
          if (block.type === "tool_use") {
            finalToolCalls.push({ id: block.id, name: block.name, args: block.input as Record<string, unknown> });
          }
        }

        yield {
          type: "done",
          response: {
            content: textContent,
            toolCalls: finalToolCalls,
            finishReason: finalMessage.stop_reason === "tool_use" ? "tool_calls" : "stop",
            usage: {
              promptTokens: finalMessage.usage.input_tokens,
              completionTokens: finalMessage.usage.output_tokens,
              totalTokens: finalMessage.usage.input_tokens + finalMessage.usage.output_tokens,
            },
          },
        };
        return;
      }
    }

    // Fallback if stream ended without message_stop
    const finalMessage = await stream.finalMessage();
    const finalToolCalls: NormalizedToolCall[] = [];
    for (const block of finalMessage.content) {
      if (block.type === "tool_use") {
        finalToolCalls.push({ id: block.id, name: block.name, args: block.input as Record<string, unknown> });
      }
    }
    yield {
      type: "done",
      response: {
        content: textContent,
        toolCalls: finalToolCalls,
        finishReason: finalMessage.stop_reason === "tool_use" ? "tool_calls" : "stop",
        usage: {
          promptTokens: finalMessage.usage.input_tokens,
          completionTokens: finalMessage.usage.output_tokens,
          totalTokens: finalMessage.usage.input_tokens + finalMessage.usage.output_tokens,
        },
      },
    };
  }
}
