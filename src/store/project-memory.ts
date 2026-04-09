/**
 * Project Memory — persistent per-project learning that evolves across sessions.
 * Tracks audit trends, issue patterns, tool effectiveness, and user preferences.
 */

import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { eq, desc } from "drizzle-orm";

// ── Schema ──

export const auditSnapshots = sqliteTable("audit_snapshots", {
  id: text("id").primaryKey(),
  url: text("url").notNull(),
  overallScore: real("overall_score"),
  entityClarity: real("entity_clarity"),
  factDensity: real("fact_density"),
  schemaScore: real("schema_score"),
  aeoScore: real("aeo_score"),
  findings: text("findings"), // JSON array of key findings
  timestamp: integer("timestamp").notNull(),
});

export const issuePatterns = sqliteTable("issue_patterns", {
  id: text("id").primaryKey(),
  issueType: text("issue_type").notNull(),
  pagePattern: text("page_pattern"), // e.g., "service pages", "homepage"
  occurrenceCount: integer("occurrence_count").default(1),
  fixStrategy: text("fix_strategy"),
  successRate: real("success_rate"),
  lastSeen: integer("last_seen"),
});

export const toolOutcomes = sqliteTable("tool_outcomes", {
  id: text("id").primaryKey(),
  toolName: text("tool_name").notNull(),
  taskType: text("task_type"),
  success: integer("success").notNull(), // 1 or 0
  durationMs: integer("duration_ms"),
  errorMessage: text("error_message"),
  timestamp: integer("timestamp").notNull(),
});

export const learnedPreferences = sqliteTable("learned_preferences", {
  id: text("id").primaryKey(),
  category: text("category").notNull(), // "h1_style", "schema_type", "content_tone"
  preference: text("preference").notNull(),
  reason: text("reason"),
  createdAt: integer("created_at").notNull(),
});

export const skillNotes = sqliteTable("skill_notes", {
  id: text("id").primaryKey(),
  skillFile: text("skill_file").notNull(),
  originalRule: text("original_rule"),
  adaptedRule: text("adapted_rule").notNull(),
  reason: text("reason"),
  effectiveness: real("effectiveness"),
  createdAt: integer("created_at").notNull(),
});

// ── Store ──

// Accept any Drizzle DB instance (the schema generic varies between global/project)
type ProjectDb = BetterSQLite3Database<any>;

export class ProjectMemory {
  private db: ProjectDb;

  constructor(db: ProjectDb) {
    this.db = db;
  }

  // ── Audit Snapshots ──

  recordAuditSnapshot(url: string, scores: {
    overall?: number;
    entityClarity?: number;
    factDensity?: number;
    schema?: number;
    aeo?: number;
    findings?: string[];
  }): void {
    try {
      this.db.insert(auditSnapshots).values({
        id: crypto.randomUUID(),
        url,
        overallScore: scores.overall ?? null,
        entityClarity: scores.entityClarity ?? null,
        factDensity: scores.factDensity ?? null,
        schemaScore: scores.schema ?? null,
        aeoScore: scores.aeo ?? null,
        findings: scores.findings ? JSON.stringify(scores.findings) : null,
        timestamp: Date.now(),
      }).run();
    } catch { /* table may not exist yet */ }
  }

  getAuditTrend(url: string, limit = 10): Array<{ overall: number | null; entityClarity: number | null; timestamp: number }> {
    try {
      return this.db.select({
        overall: auditSnapshots.overallScore,
        entityClarity: auditSnapshots.entityClarity,
        timestamp: auditSnapshots.timestamp,
      })
        .from(auditSnapshots)
        .where(eq(auditSnapshots.url, url))
        .orderBy(desc(auditSnapshots.timestamp))
        .limit(limit)
        .all()
        .reverse(); // Oldest first for trend
    } catch { return []; }
  }

  // ── Issue Patterns ──

  recordIssue(issueType: string, pagePattern?: string, fixStrategy?: string): void {
    try {
      const existing = this.db.select()
        .from(issuePatterns)
        .where(eq(issuePatterns.issueType, issueType))
        .get();

      if (existing) {
        this.db.update(issuePatterns)
          .set({
            occurrenceCount: (existing.occurrenceCount ?? 0) + 1,
            fixStrategy: fixStrategy || existing.fixStrategy,
            lastSeen: Date.now(),
          })
          .where(eq(issuePatterns.id, existing.id))
          .run();
      } else {
        this.db.insert(issuePatterns).values({
          id: crypto.randomUUID(),
          issueType,
          pagePattern,
          fixStrategy,
          occurrenceCount: 1,
          lastSeen: Date.now(),
        }).run();
      }
    } catch { /* table may not exist yet */ }
  }

  getRecurringIssues(minCount = 2): Array<{ issueType: string; count: number; fixStrategy: string | null }> {
    try {
      return this.db.select({
        issueType: issuePatterns.issueType,
        count: issuePatterns.occurrenceCount,
        fixStrategy: issuePatterns.fixStrategy,
      })
        .from(issuePatterns)
        .orderBy(desc(issuePatterns.occurrenceCount))
        .all()
        .filter((r) => (r.count ?? 0) >= minCount) as Array<{ issueType: string; count: number; fixStrategy: string | null }>;
    } catch { return []; }
  }

  // ── Tool Outcomes ──

  recordToolOutcome(toolName: string, success: boolean, taskType?: string, durationMs?: number, error?: string): void {
    try {
      this.db.insert(toolOutcomes).values({
        id: crypto.randomUUID(),
        toolName,
        taskType: taskType ?? null,
        success: success ? 1 : 0,
        durationMs: durationMs ?? null,
        errorMessage: error ?? null,
        timestamp: Date.now(),
      }).run();
    } catch { /* table may not exist yet */ }
  }

  // ── Skill Notes ──

  addSkillNote(skillFile: string, adaptedRule: string, reason: string, originalRule?: string): void {
    try {
      this.db.insert(skillNotes).values({
        id: crypto.randomUUID(),
        skillFile,
        originalRule: originalRule ?? null,
        adaptedRule,
        reason,
        createdAt: Date.now(),
      }).run();
    } catch { /* table may not exist yet */ }
  }

  getSkillNotes(skillFile?: string): Array<{ adaptedRule: string; reason: string | null; createdAt: number }> {
    try {
      let query = this.db.select({
        adaptedRule: skillNotes.adaptedRule,
        reason: skillNotes.reason,
        createdAt: skillNotes.createdAt,
      }).from(skillNotes);

      if (skillFile) {
        query = query.where(eq(skillNotes.skillFile, skillFile)) as typeof query;
      }
      return query.orderBy(desc(skillNotes.createdAt)).limit(20).all();
    } catch { return []; }
  }

  // ── Summary for Agent Context ──

  /**
   * Format project memory as context for agent injection at session start.
   */
  formatForAgent(liveUrl: string): string {
    const sections: string[] = ["## Project Intelligence (learned from past sessions)\n"];

    // Audit trend
    const trend = this.getAuditTrend(liveUrl, 5);
    if (trend.length > 0) {
      const latest = trend[trend.length - 1]!;
      const first = trend[0]!;
      sections.push(`**Audit history:** ${trend.length} audits tracked`);
      if (latest.overall !== null) {
        sections.push(`**Current score:** ${latest.overall}/10`);
      }
      if (trend.length >= 2 && first.overall !== null && latest.overall !== null) {
        const delta = latest.overall - first.overall;
        sections.push(`**Score trend:** ${delta > 0 ? "+" : ""}${delta.toFixed(1)} over ${trend.length} audits`);
      }
      sections.push("");
    }

    // Recurring issues
    const issues = this.getRecurringIssues();
    if (issues.length > 0) {
      sections.push("**Recurring issues on this project:**");
      for (const issue of issues.slice(0, 5)) {
        sections.push(`- ${issue.issueType} (seen ${issue.count}x)${issue.fixStrategy ? ` — fix: ${issue.fixStrategy}` : ""}`);
      }
      sections.push("");
    }

    // Learned rules
    const notes = this.getSkillNotes();
    if (notes.length > 0) {
      sections.push("**Learned rules for this project:**");
      for (const note of notes.slice(0, 5)) {
        sections.push(`- ${note.adaptedRule} (${note.reason})`);
      }
      sections.push("");
    }

    return sections.length > 1 ? sections.join("\n") : "";
  }
}
