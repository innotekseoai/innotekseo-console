export type AgentMode = "autopilot" | "supervised";

export interface AgentState {
  mode: AgentMode;
  isRunning: boolean;
  currentToolCall?: string;
  turnCount: number;
  tokensUsed: number;
}

export interface ConversationMessage {
  role: "user" | "assistant" | "tool";
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: unknown;
  timestamp: number;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  source: "local" | "mcp" | "custom";
  requiresApproval: boolean;
}

export interface ToolCallRequest {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolCallResult {
  id: string;
  name: string;
  result: unknown;
  isError: boolean;
  durationMs: number;
}
