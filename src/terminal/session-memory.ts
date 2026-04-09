/**
 * Session Working Memory — tracks findings, actions, and pending items
 * within a single session for intelligent context injection.
 *
 * Injected into every agent call so the agent knows what happened
 * earlier in the session without re-running commands.
 */

export interface Finding {
  source: "audit" | "aeo" | "competitor" | "scan";
  timestamp: number;
  summary: string;
  score?: string;
  keyPoints: string[];
}

export interface Action {
  command: string;
  timestamp: number;
  editsApplied: number;
  editsFailed: number;
  pagesCreated: number;
  files: string[];
}

export class SessionMemory {
  private findings: Finding[] = [];
  private actions: Action[] = [];
  private pendingItems: string[] = [];
  private currentWorkflow = "";

  // ── Recording ──

  recordFinding(source: Finding["source"], summary: string, keyPoints: string[], score?: string): void {
    this.findings.push({ source, timestamp: Date.now(), summary, score, keyPoints });
    // Extract pending items from key points
    for (const point of keyPoints) {
      if (/\b(add|create|fix|update|implement|enhance|expand|write)\b/i.test(point)) {
        this.pendingItems.push(point);
      }
    }
    this.currentWorkflow = source;
  }

  recordAction(command: string, result: { editsApplied: number; editsFailed: number; pagesCreated: number; files: string[] }): void {
    this.actions.push({ command, timestamp: Date.now(), ...result });
    // Remove pending items that match applied files
    if (result.files.length > 0) {
      this.pendingItems = this.pendingItems.filter((item) => {
        return !result.files.some((f) => item.toLowerCase().includes(f.toLowerCase().split("/").pop()!.replace(".astro", "")));
      });
    }
    this.currentWorkflow += `→${command}`;
  }

  // ── Context Formatting ──

  /**
   * Format session memory as a concise context block for agent injection.
   * This is prepended to the agent's system context before each call.
   */
  formatForAgent(): string {
    if (this.findings.length === 0 && this.actions.length === 0) return "";

    const sections: string[] = ["## Session Context (what happened so far)\n"];

    // Latest finding
    const latest = this.findings[this.findings.length - 1];
    if (latest) {
      sections.push(`**Last analysis (${latest.source}):** ${latest.summary}`);
      if (latest.score) sections.push(`**Score:** ${latest.score}`);
      if (latest.keyPoints.length > 0) {
        sections.push("**Key findings:**");
        for (const point of latest.keyPoints.slice(0, 8)) {
          sections.push(`- ${point}`);
        }
      }
      sections.push("");
    }

    // Actions taken
    if (this.actions.length > 0) {
      const lastAction = this.actions[this.actions.length - 1]!;
      sections.push(`**Last action (${lastAction.command}):** ${lastAction.editsApplied} edits applied, ${lastAction.pagesCreated} pages created`);
      if (lastAction.files.length > 0) {
        sections.push(`**Files changed:** ${lastAction.files.slice(0, 5).join(", ")}`);
      }
      sections.push("");
    }

    // Pending recommendations
    if (this.pendingItems.length > 0) {
      sections.push("**Pending recommendations (not yet applied):**");
      for (const item of this.pendingItems.slice(0, 5)) {
        sections.push(`- ${item}`);
      }
      sections.push("");
    }

    sections.push(`**Workflow:** ${this.currentWorkflow || "starting"}`);
    return sections.join("\n");
  }

  /**
   * Get a short status line for the TUI status bar.
   */
  getStatusLine(): string {
    const parts: string[] = [];

    const lastFinding = this.findings[this.findings.length - 1];
    if (lastFinding) {
      const label = lastFinding.source.charAt(0).toUpperCase() + lastFinding.source.slice(1);
      parts.push(lastFinding.score ? `${label}: ${lastFinding.score}` : `${label}: done`);
    }

    if (this.pendingItems.length > 0) {
      parts.push(`${this.pendingItems.length} pending`);
    }

    const lastAction = this.actions[this.actions.length - 1];
    if (lastAction && lastAction.editsApplied > 0) {
      parts.push(`${lastAction.editsApplied} edits applied`);
    }

    return parts.length > 0 ? parts.join(" · ") : "";
  }

  /**
   * Generate contextual suggestions based on session state.
   * Returns command strings the user might want to run next.
   */
  getDynamicSuggestions(): string[] {
    const lastFinding = this.findings[this.findings.length - 1];
    const lastAction = this.actions[this.actions.length - 1];

    // After audit
    if (lastFinding?.source === "audit" && !lastAction) {
      const suggestions = ["/act"];
      if (lastFinding.keyPoints.some((p) => /FAQ|faq/i.test(p))) {
        suggestions.push("/write FAQ for services");
      }
      if (lastFinding.keyPoints.some((p) => /H1|heading/i.test(p))) {
        suggestions.push("/fix");
      }
      return suggestions.slice(0, 3);
    }

    // After AEO
    if (lastFinding?.source === "aeo" && !lastAction) {
      return ["/fix", "/write FAQ for services", "/schema"];
    }

    // After competitor
    if (lastFinding?.source === "competitor" && !lastAction) {
      const suggestions = ["/act"];
      if (lastFinding.keyPoints.some((p) => /blog|article|case study/i.test(p))) {
        suggestions.push("/newBlog " + (lastFinding.keyPoints.find((p) => /blog|article/i.test(p))?.slice(0, 40) || "topic"));
      }
      suggestions.push("/write");
      return suggestions.slice(0, 3);
    }

    // After action
    if (lastAction) {
      if (lastAction.editsFailed > 0) return ["/act", "/fix"];
      return ["/audit", "! git diff", "! git status"];
    }

    // Default
    return ["/scan", "/audit", "/aeo"];
  }

  /**
   * Extract score and key findings from audit/strategy text.
   * Used by handlers to build structured findings from raw MCP output.
   */
  static extractFindings(text: string): { score: string | undefined; keyPoints: string[] } {
    // Try to find a score
    let score: string | undefined;
    const scoreMatch = text.match(/(?:score|grade|rating)[:\s]*(\d+(?:\.\d+)?(?:\/10)?|[A-F][+-]?)/i);
    if (scoreMatch) score = scoreMatch[1];
    const entityMatch = text.match(/entity\s*clarity[:\s]*(\d+(?:\.\d+)?\/10)/i);
    if (entityMatch && !score) score = `Entity: ${entityMatch[1]}`;

    // Extract key action items (lines with "Action:", bullets starting with action verbs)
    const keyPoints: string[] = [];
    const lines = text.split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^\*?\s*\*?\*?Action:?\*?\*?/i.test(trimmed)) {
        keyPoints.push(trimmed.replace(/^\*?\s*\*?\*?Action:?\*?\*?\s*/i, "").slice(0, 120));
      } else if (/^[-*]\s+(add|create|fix|update|implement|enhance|deploy|include)/i.test(trimmed)) {
        keyPoints.push(trimmed.replace(/^[-*]\s+/, "").slice(0, 120));
      }
    }

    return { score, keyPoints: keyPoints.slice(0, 10) };
  }

  // ── State checks ──

  hasFindings(): boolean { return this.findings.length > 0; }
  hasPendingItems(): boolean { return this.pendingItems.length > 0; }
  getLastFinding(): Finding | undefined { return this.findings[this.findings.length - 1]; }
  clear(): void { this.findings = []; this.actions = []; this.pendingItems = []; this.currentWorkflow = ""; }

  // ── Persistence ──

  serialize(): string {
    return JSON.stringify({
      findings: this.findings,
      actions: this.actions,
      pendingItems: this.pendingItems,
      currentWorkflow: this.currentWorkflow,
    });
  }

  static deserialize(json: string): SessionMemory {
    const mem = new SessionMemory();
    try {
      const data = JSON.parse(json) as {
        findings?: Finding[];
        actions?: Action[];
        pendingItems?: string[];
        currentWorkflow?: string;
      };
      mem.findings = data.findings ?? [];
      mem.actions = data.actions ?? [];
      mem.pendingItems = data.pendingItems ?? [];
      mem.currentWorkflow = data.currentWorkflow ?? "";
    } catch { /* invalid JSON — start fresh */ }
    return mem;
  }
}
