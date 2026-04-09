/**
 * Skill Evolution — auto-updates project skill files based on outcomes.
 *
 * After an audit→fix→re-audit cycle, compares scores and appends
 * learned rules to .innotekseo/INNOTEKSEO.md so future sessions
 * benefit from what worked on this project.
 */

import fs from "node:fs";
import path from "node:path";
import type { ProjectMemory } from "../store/project-memory.js";

interface ScoreSnapshot {
  overall?: number;
  entityClarity?: number;
  factDensity?: number;
  schema?: number;
}

/**
 * Compare before/after audit scores and generate learned rules.
 * Appends insights to .innotekseo/INNOTEKSEO.md and records in project memory.
 */
export function evolveSkills(
  projectDir: string,
  before: ScoreSnapshot,
  after: ScoreSnapshot,
  changesApplied: string[],
  memory?: ProjectMemory,
): string[] {
  const insights: string[] = [];
  const today = new Date().toISOString().split("T")[0]!;

  // Entity clarity improved
  if (before.entityClarity != null && after.entityClarity != null) {
    const delta = after.entityClarity - before.entityClarity;
    if (delta > 0.5) {
      const changes = changesApplied.filter((c) => /H1|heading|brand|entity|organization|disambiguating/i.test(c));
      if (changes.length > 0) {
        const insight = `Entity clarity improved by ${delta.toFixed(1)} points. Effective changes: ${changes.slice(0, 3).join("; ")}`;
        insights.push(insight);
        memory?.addSkillNote("entity_clarity", insight, `Score ${before.entityClarity}→${after.entityClarity}`, changes.join("; "));
      }
    }
    if (delta < -0.5) {
      const insight = `Entity clarity dropped by ${Math.abs(delta).toFixed(1)} points. Review recent changes for over-optimization.`;
      insights.push(insight);
      memory?.addSkillNote("entity_clarity", insight, `Score ${before.entityClarity}→${after.entityClarity}`);
    }
  }

  // Schema improved
  if (before.schema != null && after.schema != null) {
    const delta = after.schema - before.schema;
    if (delta > 0.5) {
      const insight = `Schema score improved by ${delta.toFixed(1)} points.`;
      insights.push(insight);
      memory?.addSkillNote("schema", insight, `Score ${before.schema}→${after.schema}`);
    }
  }

  // Overall improved
  if (before.overall != null && after.overall != null) {
    const delta = after.overall - before.overall;
    if (delta > 0) {
      insights.push(`Overall GEO score improved: ${before.overall}→${after.overall} (+${delta.toFixed(1)})`);
    }
  }

  // Append to INNOTEKSEO.md
  if (insights.length > 0) {
    appendLearnedRules(projectDir, today, insights);
  }

  return insights;
}

/**
 * Record issue patterns from audit findings for learning.
 */
export function recordIssuePatterns(
  findings: string[],
  memory: ProjectMemory,
): void {
  for (const finding of findings) {
    // Classify issue types from finding text
    if (/\bH1\b|heading/i.test(finding)) {
      memory.recordIssue("h1_issues", undefined, "Update H1 to 'Topic — Brand' pattern");
    }
    if (/\bFAQ\b|faq/i.test(finding)) {
      memory.recordIssue("missing_faq", undefined, "Add FAQ section with FAQPage schema");
    }
    if (/\bschema\b|json-ld|structured data/i.test(finding)) {
      memory.recordIssue("schema_gaps", undefined, "Add or enhance JSON-LD schema");
    }
    if (/\bentity\b|brand.*clarity|disambiguating/i.test(finding)) {
      memory.recordIssue("entity_clarity", undefined, "Add disambiguatingDescription and brand mentions");
    }
    if (/\bbreadcrumb/i.test(finding)) {
      memory.recordIssue("missing_breadcrumbs", undefined, "Implement BreadcrumbList schema");
    }
    if (/\bfact\b|fact.density/i.test(finding)) {
      memory.recordIssue("low_fact_density", undefined, "Add verifiable facts (prices, dates, stats)");
    }
  }
}

function appendLearnedRules(projectDir: string, date: string, insights: string[]): void {
  const filePath = path.join(projectDir, ".innotekseo", "INNOTEKSEO.md");
  try {
    let content = "";
    if (fs.existsSync(filePath)) {
      content = fs.readFileSync(filePath, "utf-8");
    }

    // Check if "Learned Rules" section exists
    if (!content.includes("## Learned Rules")) {
      content += "\n\n## Learned Rules (auto-updated by InnotekSEO)\n";
    }

    // Append new insights
    const newSection = `\n### ${date}\n${insights.map((i) => `- ${i}`).join("\n")}\n`;
    content += newSection;

    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf-8");
  } catch { /* skip if can't write */ }
}
