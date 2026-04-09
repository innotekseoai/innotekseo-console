import type { ToolRegistry } from "../tools/registry.js";
import type { AgentRuntime, AgentCallbacks } from "../agent/runtime.js";
import type {
  CommandDefinition,
  CommandResult,
  StepResult,
} from "./types.js";
import { substituteVariables, type SubstitutionContext } from "./variables.js";

export interface ExecutorDeps {
  toolRegistry: ToolRegistry;
  agentRuntime: AgentRuntime | null;
  projectConfig: Record<string, string>;
}

export interface ExecutionCallbacks {
  onStepStart?: (stepIndex: number, description: string) => void;
  onStepComplete?: (stepIndex: number, result: StepResult) => void;
  onAgentText?: (text: string) => void;
}

export class CommandExecutor {
  private deps: ExecutorDeps;

  constructor(deps: ExecutorDeps) {
    this.deps = deps;
  }

  async execute(
    command: CommandDefinition,
    userArgs: Record<string, string>,
    callbacks?: ExecutionCallbacks,
  ): Promise<CommandResult> {
    const start = performance.now();

    // Merge defaults into user args
    const resolvedArgs = this.resolveArgs(command, userArgs);

    try {
      switch (command.type) {
        case "simple":
          return await this.executeSimple(command, resolvedArgs, start);
        case "workflow":
          return await this.executeWorkflow(command, resolvedArgs, start, callbacks);
        case "agentic":
          return await this.executeAgentic(command, resolvedArgs, start, callbacks);
        default:
          return { success: false, error: `Unknown command type: ${command.type}`, durationMs: elapsed(start) };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        durationMs: elapsed(start),
      };
    }
  }

  private resolveArgs(command: CommandDefinition, userArgs: Record<string, string>): Record<string, string> {
    const resolved = { ...userArgs };
    if (command.args) {
      for (const argDef of command.args) {
        if (!(argDef.name in resolved) && argDef.default !== undefined) {
          resolved[argDef.name] = argDef.default;
        }
      }
    }
    return resolved;
  }

  private async executeSimple(
    command: CommandDefinition,
    userArgs: Record<string, string>,
    start: number,
  ): Promise<CommandResult> {
    if (!command.tool) {
      return { success: false, error: `Simple command "${command.name}": no tool specified`, durationMs: elapsed(start) };
    }

    const ctx: SubstitutionContext = {
      prev: undefined,
      input: userArgs,
      project: this.deps.projectConfig,
    };
    const args = substituteVariables(command.toolArgs, ctx);

    const { result, isError, durationMs } = await this.deps.toolRegistry.execute(command.tool, args);
    return {
      success: !isError,
      data: isError ? undefined : result,
      error: isError ? String(result) : undefined,
      durationMs: durationMs,
    };
  }

  private async executeWorkflow(
    command: CommandDefinition,
    userArgs: Record<string, string>,
    start: number,
    callbacks?: ExecutionCallbacks,
  ): Promise<CommandResult> {
    if (!command.workflow || command.workflow.length === 0) {
      return { success: false, error: `Workflow command "${command.name}": no workflow steps`, durationMs: elapsed(start) };
    }

    const stepResults: StepResult[] = [];
    let prevResult: string | undefined;

    for (let i = 0; i < command.workflow.length; i++) {
      const step = command.workflow[i]!;
      callbacks?.onStepStart?.(i, step.description);

      const ctx: SubstitutionContext = {
        prev: prevResult,
        input: userArgs,
        project: this.deps.projectConfig,
      };
      const args = substituteVariables(step.args, ctx);
      const { result, isError, durationMs } = await this.deps.toolRegistry.execute(step.tool, args);

      const stepResult: StepResult = {
        tool: step.tool,
        description: step.description,
        data: result,
        isError,
        durationMs,
      };

      if (isError && step.optional) {
        stepResult.skipped = true;
        stepResults.push(stepResult);
        callbacks?.onStepComplete?.(i, stepResult);
        // Don't update prevResult — keep the previous step's result
        continue;
      }

      if (isError) {
        stepResults.push(stepResult);
        callbacks?.onStepComplete?.(i, stepResult);
        return {
          success: false,
          error: `Step ${i + 1} ("${step.description}") failed: ${String(result)}`,
          stepResults,
          durationMs: elapsed(start),
        };
      }

      // Serialize result for $prev substitution
      prevResult = typeof result === "string" ? result : JSON.stringify(result);
      stepResults.push(stepResult);
      callbacks?.onStepComplete?.(i, stepResult);
    }

    // Final data is the last successful step's result
    const lastSuccess = stepResults.filter((s) => !s.skipped && !s.isError).pop();
    return {
      success: true,
      data: lastSuccess?.data,
      stepResults,
      durationMs: elapsed(start),
    };
  }

  private async executeAgentic(
    command: CommandDefinition,
    userArgs: Record<string, string>,
    start: number,
    callbacks?: ExecutionCallbacks,
  ): Promise<CommandResult> {
    if (!command.agentPrompt) {
      return { success: false, error: `Agentic command "${command.name}": no agentPrompt`, durationMs: elapsed(start) };
    }

    if (!this.deps.agentRuntime) {
      return { success: false, error: "Agent runtime not available", durationMs: elapsed(start) };
    }

    const ctx: SubstitutionContext = {
      prev: undefined,
      input: userArgs,
      project: this.deps.projectConfig,
    };

    // Substitute variables in the prompt template
    const prompt = substituteVariables({ _prompt: command.agentPrompt }, ctx)._prompt as string;

    let responseText = "";
    const agentCallbacks: AgentCallbacks = {
      onText: (text) => {
        responseText += text;
        callbacks?.onAgentText?.(text);
      },
      onToolCall: () => {},
      onToolResult: () => {},
      onDone: () => {},
    };

    await this.deps.agentRuntime.run(prompt, agentCallbacks);

    return {
      success: true,
      data: responseText,
      durationMs: elapsed(start),
    };
  }
}

function elapsed(start: number): number {
  return Math.round(performance.now() - start);
}
