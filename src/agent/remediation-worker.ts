import { AgentRuntime } from "./runtime.js";
import { ToolRegistry, type RegisteredTool } from "../tools/registry.js";
import type { LlmProvider } from "../llm/provider.js";

const ALLOWED_TOOLS = new Set(["read_file", "edit_file", "write_file", "run_shell"]);

const REMEDIATION_WORKER_PROMPT = `You are a remediation executor. You apply edit instructions precisely.

YOUR ONLY PURPOSE: Execute the numbered changes provided in the user message using edit_file.
The instructions are given to you DIRECTLY — do NOT read any files to find them. Just execute what is in the message.

HOW TO EXECUTE EACH CHANGE:
1. Find the "Before" code block in the instructions — this is your edit_file old_text
2. Find the "After" code block — this is your edit_file new_text
3. Call edit_file with the file path, old_text, and new_text
4. If edit_file fails (old_text not found):
   a. Re-read the target file ONCE with read_file
   b. Check if the "After" text ALREADY EXISTS in the file — if so, mark as SKIPPED and move on
   c. Otherwise, find the closest matching text and retry ONCE with corrected old_text
   d. If retry also fails, mark as FAILED and move to next change
5. Move to the next change immediately — do not explain or plan

RULES:
- Execute changes in order (Change 1, 2, ... N)
- Do NOT read remediation-instructions.md or remediation-plan.md — your instructions are in the message
- Do NOT read the same file more than twice per change
- Do NOT retry the same edit more than once
- After all changes, run "npm run build" via run_shell
- Output a summary table: change number, file, status (APPLIED/SKIPPED/FAILED)

You are an executor. Apply edit. Next.`;

/**
 * Create a remediation worker — hyper-focused on following instruction files.
 * Has minimal tools (read, edit, shell) and zero creative latitude.
 */
export function createRemediationWorker(
  llm: LlmProvider,
  projectTools: RegisteredTool[],
): AgentRuntime {
  const registry = new ToolRegistry();
  for (const tool of projectTools) {
    if (ALLOWED_TOOLS.has(tool.name)) {
      registry.register(tool);
    }
  }

  return new AgentRuntime(llm, registry, {
    systemPrompt: REMEDIATION_WORKER_PROMPT,
    maxIterations: 80,
    temperature: 0.2, // Minimal creativity — follow instructions literally
    maxTokens: 8192,
  });
}
