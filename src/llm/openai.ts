import OpenAI from "openai";
import type { LlmProvider, LlmRequest, LlmResponse, LlmStreamEvent, NormalizedToolCall } from "./provider.js";
import { toOpenAITool } from "./tool-schema.js";

export class OpenAIProvider implements LlmProvider {
  readonly name = "openai";
  readonly model: string;
  private client: OpenAI;

  constructor(apiKey: string, model: string = "gpt-4o") {
    this.model = model;
    this.client = new OpenAI({ apiKey });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const openaiMessages = request.messages.map((m) => {
      if (m.role === "tool") {
        return { role: "tool" as const, tool_call_id: m.toolCallId ?? "", content: m.content };
      }
      return { role: m.role as "system" | "user" | "assistant", content: m.content };
    });
    const tools = request.tools?.map(toOpenAITool) ?? [];

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: openaiMessages,
      tools: tools.length > 0 ? tools : undefined,
      temperature: request.temperature,
      max_tokens: request.maxTokens,
    });

    const choice = response.choices[0]!;
    const toolCalls: NormalizedToolCall[] =
      choice.message.tool_calls?.map((tc) => ({
        id: tc.id,
        name: tc.function.name,
        args: JSON.parse(tc.function.arguments) as Record<string, unknown>,
      })) ?? [];

    return {
      content: choice.message.content ?? "",
      toolCalls,
      finishReason: choice.finish_reason === "tool_calls" ? "tool_calls" : "stop",
      usage: {
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        totalTokens: response.usage?.total_tokens ?? 0,
      },
    };
  }

  async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
    const openaiMessages = request.messages.map((m) => {
      if (m.role === "tool") {
        return { role: "tool" as const, tool_call_id: m.toolCallId ?? "", content: m.content };
      }
      return { role: m.role as "system" | "user" | "assistant", content: m.content };
    });
    const tools = request.tools?.map(toOpenAITool) ?? [];

    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages: openaiMessages,
      tools: tools.length > 0 ? tools : undefined,
      temperature: request.temperature,
      max_tokens: request.maxTokens,
      stream: true,
    });

    let textContent = "";
    const toolCallBuilders = new Map<number, { id: string; name: string; args: string }>();
    let promptTokens = 0;
    let completionTokens = 0;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;
      if (!delta) continue;

      if (delta.content) {
        textContent += delta.content;
        yield { type: "text", text: delta.content };
      }

      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx = tc.index;
          if (!toolCallBuilders.has(idx)) {
            toolCallBuilders.set(idx, { id: tc.id ?? "", name: tc.function?.name ?? "", args: "" });
            if (tc.id && tc.function?.name) {
              yield { type: "tool_call_start", id: tc.id, name: tc.function.name };
            }
          }
          const builder = toolCallBuilders.get(idx)!;
          if (tc.id) builder.id = tc.id;
          if (tc.function?.name) builder.name = tc.function.name;
          if (tc.function?.arguments) {
            builder.args += tc.function.arguments;
            yield { type: "tool_call_args", id: builder.id, argsChunk: tc.function.arguments };
          }
        }
      }

      if (chunk.usage) {
        promptTokens = chunk.usage.prompt_tokens ?? 0;
        completionTokens = chunk.usage.completion_tokens ?? 0;
      }
    }

    const toolCalls: NormalizedToolCall[] = [];
    for (const builder of toolCallBuilders.values()) {
      try {
        const args = JSON.parse(builder.args || "{}") as Record<string, unknown>;
        toolCalls.push({ id: builder.id, name: builder.name, args });
      } catch {
        toolCalls.push({ id: builder.id, name: builder.name, args: {} });
      }
      yield { type: "tool_call_end", id: builder.id };
    }

    yield {
      type: "done",
      response: {
        content: textContent,
        toolCalls,
        finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
        usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens },
      },
    };
  }
}
