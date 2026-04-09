import type {
  CommandDefinition,
  CommandCategory,
} from "./types.js";

export interface CommandSummary {
  name: string;
  description: string;
  category: CommandCategory;
  type: string;
  args: CommandDefinition["args"];
}

export class CommandRegistry {
  private commands = new Map<string, CommandDefinition>();

  register(command: CommandDefinition): void {
    this.commands.set(command.name, command);
  }

  get(name: string): CommandDefinition | undefined {
    return this.commands.get(name);
  }

  has(name: string): boolean {
    return this.commands.has(name);
  }

  getAll(): CommandDefinition[] {
    return Array.from(this.commands.values());
  }

  getByCategory(category: CommandCategory): CommandDefinition[] {
    return this.getAll().filter((c) => c.category === category);
  }

  remove(name: string): boolean {
    return this.commands.delete(name);
  }

  getSummaries(): CommandSummary[] {
    return this.getAll()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({
        name: c.name,
        description: c.description,
        category: c.category,
        type: c.type,
        args: c.args,
      }));
  }
}
