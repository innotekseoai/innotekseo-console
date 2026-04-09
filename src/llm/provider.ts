import type { UnifiedToolDef } from "./tool-schema.js";

export interface LlmMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCallId?: string;
  toolName?: string;
}

export interface NormalizedToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LlmRequest {
  messages: LlmMessage[];
  tools?: UnifiedToolDef[];
  temperature?: number;
  maxTokens?: number;
}

export interface LlmResponse {
  content: string;
  toolCalls: NormalizedToolCall[];
  finishReason: "stop" | "tool_calls" | "max_tokens" | "error";
  usage: { promptTokens: number; completionTokens: number; totalTokens: number };
}

export type LlmStreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_call_start"; id: string; name: string }
  | { type: "tool_call_args"; id: string; argsChunk: string }
  | { type: "tool_call_end"; id: string }
  | { type: "done"; response: LlmResponse };

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  complete(request: LlmRequest): Promise<LlmResponse>;
  stream(request: LlmRequest): AsyncIterable<LlmStreamEvent>;
}
