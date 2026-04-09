export type CommandCategory = "seo" | "content" | "analysis" | "custom";
export type CommandType = "simple" | "workflow" | "agentic";

export interface ArgDefinition {
  name: string;
  description: string;
  required: boolean;
  default?: string;
}

export interface WorkflowStep {
  tool: string;
  args?: Record<string, string>;
  description: string;
  optional?: boolean;
}

export interface CommandDefinition {
  name: string;
  description: string;
  category: CommandCategory;
  type: CommandType;
  args?: ArgDefinition[];

  /** For simple commands: single tool call */
  tool?: string;
  toolArgs?: Record<string, string>;

  /** For workflow commands: sequence of steps */
  workflow?: WorkflowStep[];

  /** For agentic commands: prompt template for the LLM */
  agentPrompt?: string;

  /** If true, agent only gets read-only tools (scan, read, list, search). No edits. */
  readOnly?: boolean;

  /** Source: "built-in" or path to YAML file */
  source?: string;
}

export interface CommandResult {
  success: boolean;
  data?: unknown;
  error?: string;
  /** Duration in milliseconds */
  durationMs?: number;
  /** Per-step results for workflow commands */
  stepResults?: StepResult[];
}

export interface StepResult {
  tool: string;
  description: string;
  data: unknown;
  isError: boolean;
  durationMs: number;
  skipped?: boolean;
}
