import type { CommandDefinition } from "../../commands/types.js";

export function getTerminalCommands(): CommandDefinition[] {
  return [
    {
      name: "help",
      description: "Show all available commands",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "settings",
      description: "Open interactive settings (provider, model, mode, url, key)",
      category: "analysis",
      type: "simple",
      source: "terminal",
      args: [
        { name: "subcommand", description: "Setting to change: model, mode, url, key, provider", required: false },
      ],
    },
    {
      name: "reset",
      description: "Clear conversation history and start fresh",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "status",
      description: "Show current configuration summary",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "history",
      description: "Show recent messages from the current conversation",
      category: "analysis",
      type: "simple",
      source: "terminal",
      args: [
        { name: "count", description: "Number of messages to show", required: false, default: "10" },
      ],
    },
    {
      name: "compact",
      description: "Summarise conversation and free context space",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "sessions",
      description: "List recent conversation sessions",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "bug",
      description: "Open a pre-filled GitHub issue to report a bug",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "write",
      description: "Generate content using the content worker agent (e.g., /write blog post about X)",
      category: "content" as any,
      type: "simple",
      source: "terminal",
      args: [
        { name: "topic", description: "What to write", required: true },
      ],
    },
    {
      name: "model",
      description: "Switch LLM model (e.g., /model gemini-2.5-pro)",
      category: "analysis",
      type: "simple",
      source: "terminal",
      args: [
        { name: "name", description: "Model name", required: false },
      ],
    },
    {
      name: "plan",
      description: "Plan a command without executing (e.g., /plan fix)",
      category: "analysis",
      type: "simple",
      source: "terminal",
      args: [
        { name: "command", description: "Command to plan", required: true },
      ],
    },
    {
      name: "act",
      description: "Execute the last /plan",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "connect",
      description: "Connect to InnotekSEO MCP (usage: /connect <api-key>)",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
    {
      name: "startup",
      description: "Configure auto-actions on launch (e.g., /startup scan on)",
      category: "analysis",
      type: "simple",
      source: "terminal",
      args: [
        { name: "setting", description: "Setting to toggle: scan, facts", required: false },
        { name: "value", description: "on or off", required: false },
      ],
    },
    {
      name: "remember",
      description: "Save a preference for this project (e.g., /remember always use short H1 titles)",
      category: "analysis",
      type: "simple",
      source: "terminal",
      args: [
        { name: "preference", description: "What to remember", required: true },
      ],
    },
    {
      name: "exit",
      description: "Exit the terminal",
      category: "analysis",
      type: "simple",
      source: "terminal",
    },
  ];
}
