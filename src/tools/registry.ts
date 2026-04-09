import type { UnifiedToolDef } from "../llm/tool-schema.js";
import type { ToolDefinition } from "../types/agent.js";

export interface RegisteredTool extends ToolDefinition {
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

export class ToolRegistry {
  private tools = new Map<string, RegisteredTool>();

  register(tool: RegisteredTool): void { this.tools.set(tool.name, tool); }
  get(name: string): RegisteredTool | undefined { return this.tools.get(name); }
  getAll(): RegisteredTool[] { return Array.from(this.tools.values()); }

  getToolDefinitions(): UnifiedToolDef[] {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name, description: t.description,
      parameters: t.parameters as UnifiedToolDef["parameters"],
    }));
  }

  async execute(name: string, args: Record<string, unknown>): Promise<{ result: unknown; isError: boolean; durationMs: number }> {
    const tool = this.tools.get(name);
    if (!tool) return { result: `Tool not found: ${name}`, isError: true, durationMs: 0 };
    const start = performance.now();
    try {
      const result = await tool.handler(args);
      return { result, isError: false, durationMs: Math.round(performance.now() - start) };
    } catch (error) {
      return { result: error instanceof Error ? error.message : String(error), isError: true, durationMs: Math.round(performance.now() - start) };
    }
  }

  has(name: string): boolean { return this.tools.has(name); }
  remove(name: string): boolean { return this.tools.delete(name); }
}
