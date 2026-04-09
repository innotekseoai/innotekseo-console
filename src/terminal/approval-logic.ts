const READ_ONLY_TOOLS = new Set(["read_file", "list_files", "search_files", "scan_project"]);

export function shouldRequestApproval(
  toolName: string,
  agentMode: "supervised" | "autopilot",
  sessionAllowedTools: Set<string>,
): boolean {
  if (agentMode !== "supervised") return false;
  if (READ_ONLY_TOOLS.has(toolName)) return false;
  if (sessionAllowedTools.has(toolName)) return false;
  return true;
}
