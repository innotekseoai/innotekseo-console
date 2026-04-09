export interface UnifiedToolDef {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

export function toGeminiTool(tool: UnifiedToolDef) {
  return { name: tool.name, description: tool.description, parameters: tool.parameters as Record<string, unknown> };
}

export function toAnthropicTool(tool: UnifiedToolDef) {
  return { name: tool.name, description: tool.description, input_schema: tool.parameters };
}

export function toOpenAITool(tool: UnifiedToolDef) {
  return { type: "function" as const, function: { name: tool.name, description: tool.description, parameters: tool.parameters } };
}
