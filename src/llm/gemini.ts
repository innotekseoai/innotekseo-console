import { GoogleGenAI } from "@google/genai";
import type { LlmProvider, LlmRequest, LlmResponse, LlmStreamEvent, LlmMessage, NormalizedToolCall } from "./provider.js";
import { toGeminiTool } from "./tool-schema.js";

export class GeminiProvider implements LlmProvider {
  readonly name = "gemini";
  readonly model: string;
  private client: GoogleGenAI;

  constructor(apiKey: string, model: string = "gemini-2.5-flash") {
    this.model = model;
    this.client = new GoogleGenAI({ apiKey });
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const tools = request.tools?.map(toGeminiTool) ?? [];
    const systemInstruction = request.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n");
    const contents = this.toGeminiContents(request.messages);

    const response = await this.client.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: systemInstruction || undefined,
        temperature: request.temperature,
        maxOutputTokens: request.maxTokens,
        tools: tools.length > 0 ? [{ functionDeclarations: tools }] : undefined,
      },
    });

    const toolCalls: NormalizedToolCall[] = [];
    let textContent = "";
    if (response.candidates?.[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.text) textContent += part.text;
        if (part.functionCall) {
          toolCalls.push({
            id: crypto.randomUUID(),
            name: part.functionCall.name!,
            args: (part.functionCall.args as Record<string, unknown>) ?? {},
          });
        }
      }
    }

    return {
      content: textContent,
      toolCalls,
      finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
      usage: {
        promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
        completionTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
      },
    };
  }

  async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
    const tools = request.tools?.map(toGeminiTool) ?? [];
    const systemInstruction = request.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n");
    const contents = this.toGeminiContents(request.messages);

    const response = await this.client.models.generateContentStream({
      model: this.model,
      contents,
      config: {
        systemInstruction: systemInstruction || undefined,
        temperature: request.temperature,
        maxOutputTokens: request.maxTokens,
        tools: tools.length > 0 ? [{ functionDeclarations: tools }] : undefined,
      },
    });

    const toolCalls: NormalizedToolCall[] = [];
    let textContent = "";
    for await (const chunk of response) {
      if (chunk.candidates?.[0]?.content?.parts) {
        for (const part of chunk.candidates[0].content.parts) {
          if (part.text) {
            textContent += part.text;
            yield { type: "text", text: part.text };
          }
          if (part.functionCall) {
            const id = crypto.randomUUID();
            const tc: NormalizedToolCall = {
              id,
              name: part.functionCall.name!,
              args: (part.functionCall.args as Record<string, unknown>) ?? {},
            };
            toolCalls.push(tc);
            yield { type: "tool_call_start", id, name: tc.name };
            yield { type: "tool_call_args", id, argsChunk: JSON.stringify(tc.args) };
            yield { type: "tool_call_end", id };
          }
        }
      }
    }
    yield {
      type: "done",
      response: {
        content: textContent,
        toolCalls,
        finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      },
    };
  }

  private toGeminiContents(messages: LlmMessage[]) {
    return messages.filter((m) => m.role !== "system").map((m) => {
      if (m.role === "tool") {
        return {
          role: "function" as const,
          parts: [{ functionResponse: { name: m.toolName ?? "unknown", response: { result: m.content } } }],
        };
      }
      return {
        role: m.role === "assistant" ? ("model" as const) : ("user" as const),
        parts: [{ text: m.content }],
      };
    });
  }
}
