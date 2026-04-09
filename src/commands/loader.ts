import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import type {
  CommandDefinition,
  CommandCategory,
  CommandType,
  WorkflowStep,
  ArgDefinition,
} from "./types.js";

const VALID_TYPES: CommandType[] = ["simple", "workflow", "agentic"];
const VALID_CATEGORIES: CommandCategory[] = ["seo", "content", "analysis", "custom"];

export function parseYamlCommand(
  content: string,
  filename: string,
): CommandDefinition | null {
  let parsed: Record<string, unknown>;
  try {
    const raw = yaml.load(content);
    if (!raw || typeof raw !== "object") return null;
    parsed = raw as Record<string, unknown>;
  } catch {
    return null;
  }

  // Validate required fields
  if (typeof parsed.name !== "string" || !parsed.name) return null;
  if (typeof parsed.type !== "string" || !VALID_TYPES.includes(parsed.type as CommandType)) return null;

  // Validate category (default to "custom")
  const category = (parsed.category as string) ?? "custom";
  if (!VALID_CATEGORIES.includes(category as CommandCategory)) return null;

  const command: CommandDefinition = {
    name: parsed.name,
    description: typeof parsed.description === "string" ? parsed.description : "",
    category: category as CommandCategory,
    type: parsed.type as CommandType,
    source: filename,
  };

  // Simple command fields
  if (typeof parsed.tool === "string") command.tool = parsed.tool;
  if (parsed.toolArgs && typeof parsed.toolArgs === "object") {
    command.toolArgs = parsed.toolArgs as Record<string, string>;
  }

  // Workflow steps
  if (Array.isArray(parsed.workflow)) {
    command.workflow = parsed.workflow
      .filter((s): s is Record<string, unknown> => s !== null && typeof s === "object")
      .map((s): WorkflowStep => ({
        tool: String(s.tool ?? ""),
        description: String(s.description ?? ""),
        args: s.args && typeof s.args === "object" ? s.args as Record<string, string> : undefined,
        optional: s.optional === true ? true : undefined,
      }));
  }

  // Agentic prompt
  if (typeof parsed.agentPrompt === "string") command.agentPrompt = parsed.agentPrompt;

  // Args
  if (Array.isArray(parsed.args)) {
    command.args = parsed.args
      .filter((a): a is Record<string, unknown> => a !== null && typeof a === "object")
      .map((a): ArgDefinition => ({
        name: String(a.name ?? ""),
        description: String(a.description ?? ""),
        required: a.required === true,
        default: typeof a.default === "string" ? a.default : undefined,
      }));
  }

  return command;
}

export function loadYamlCommands(projectDir: string): CommandDefinition[] {
  const commandsDir = path.join(projectDir, ".innotekseo", "commands");

  if (!fs.existsSync(commandsDir)) return [];

  const files = fs.readdirSync(commandsDir);
  const commands: CommandDefinition[] = [];

  for (const file of files) {
    if (!file.endsWith(".yml") && !file.endsWith(".yaml")) continue;

    try {
      const content = fs.readFileSync(path.join(commandsDir, file), "utf-8");
      const command = parseYamlCommand(content, file);
      if (command) {
        commands.push(command);
      } else {
        console.warn(`[loadYamlCommands] Skipping invalid command file: ${file}`);
      }
    } catch (err) {
      console.warn(`[loadYamlCommands] Could not read file ${file}: ${String(err)}`);
    }
  }

  return commands;
}
