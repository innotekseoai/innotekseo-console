import type { CommandDefinition } from "../types.js";

export const scanCommand: CommandDefinition = {
  name: "scan",
  description: "Scan the project directory, discover all pages and blog posts, and analyze SEO issues",
  category: "analysis",
  type: "simple",
  tool: "scan_project",
  source: "built-in",
};
