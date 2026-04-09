import { eq } from "drizzle-orm";
import type { ProjectAdapter } from "../project/adapter.js";
import type { ProjectDb } from "../store/db.js";
import { contentInventory } from "../store/schema.js";
import type { RegisteredTool } from "./registry.js";

export function createScanTool(adapter: ProjectAdapter, db: ProjectDb): RegisteredTool {
  return {
    name: "scan_project",
    description:
      "Scan the project directory, discover all pages and blog posts, analyze SEO issues, and populate the content inventory database. Returns a summary with page count, post count, and issue count.",
    parameters: {
      type: "object",
      properties: {},
    },
    source: "local",
    requiresApproval: false,
    handler: async () => {
      const [pages, posts] = await Promise.all([
        adapter.getPages(),
        adapter.getBlogPosts(),
      ]);

      let totalIssues = 0;

      // Upsert pages into content_inventory
      for (const page of pages) {
        totalIssues += page.issues.length;

        const existing = db
          .select()
          .from(contentInventory)
          .where(eq(contentInventory.path, page.path))
          .all();

        if (existing.length > 0) {
          db.update(contentInventory)
            .set({
              title: page.title,
              description: page.description ?? null,
              geoScore: page.geoScore ?? null,
              hasSchema: page.hasSchema ? 1 : 0,
              issuesJson: JSON.stringify(page.issues),
              updatedAt: Date.now(),
            })
            .where(eq(contentInventory.path, page.path))
            .run();
        } else {
          db.insert(contentInventory)
            .values({
              id: page.id,
              path: page.path,
              title: page.title,
              description: page.description ?? null,
              geoScore: page.geoScore ?? null,
              hasSchema: page.hasSchema ? 1 : 0,
              issuesJson: JSON.stringify(page.issues),
              updatedAt: Date.now(),
            })
            .run();
        }
      }

      // Upsert blog posts into content_inventory
      for (const post of posts) {
        totalIssues += post.issues.length;

        const existing = db
          .select()
          .from(contentInventory)
          .where(eq(contentInventory.path, post.path))
          .all();

        if (existing.length > 0) {
          db.update(contentInventory)
            .set({
              title: post.title,
              description: post.description ?? null,
              geoScore: post.geoScore ?? null,
              hasSchema: post.hasSchema ? 1 : 0,
              issuesJson: JSON.stringify(post.issues),
              updatedAt: Date.now(),
            })
            .where(eq(contentInventory.path, post.path))
            .run();
        } else {
          db.insert(contentInventory)
            .values({
              id: post.id,
              path: post.path,
              title: post.title,
              description: post.description ?? null,
              geoScore: post.geoScore ?? null,
              hasSchema: post.hasSchema ? 1 : 0,
              issuesJson: JSON.stringify(post.issues),
              updatedAt: Date.now(),
            })
            .run();
        }
      }

      // Build detailed issue breakdown
      const issuesByType: Record<string, number> = {};
      const pagesWithIssues: Array<{ path: string; title: string; issues: string[] }> = [];
      const pagesOk: string[] = [];

      for (const page of pages) {
        if (page.issues.length > 0) {
          pagesWithIssues.push({ path: page.path, title: page.title, issues: page.issues });
          for (const issue of page.issues) {
            issuesByType[issue] = (issuesByType[issue] ?? 0) + 1;
          }
        } else {
          pagesOk.push(page.path);
        }
      }

      // Format as readable text for the agent
      let summary = `## Scan Results\n`;
      summary += `- **${pages.length} pages**, ${posts.length} blog posts\n`;
      summary += `- **${totalIssues} issues** across ${pagesWithIssues.length} pages\n`;
      summary += `- **${pagesOk.length} pages** have no issues\n\n`;

      if (Object.keys(issuesByType).length > 0) {
        summary += `### Issue Breakdown\n`;
        for (const [issue, count] of Object.entries(issuesByType).sort((a, b) => b[1] - a[1])) {
          summary += `- ${issue}: ${count} pages\n`;
        }
        summary += `\n`;
      }

      if (pagesWithIssues.length > 0) {
        summary += `### Pages With Issues\n`;
        for (const p of pagesWithIssues) {
          summary += `- **${p.path}** (${p.title}): ${p.issues.join(", ")}\n`;
        }
        summary += `\n`;
      }

      if (pagesOk.length > 0) {
        summary += `### Pages OK (no issues)\n`;
        for (const p of pagesOk) {
          summary += `- ${p}\n`;
        }
      }

      return summary;
    },
  };
}
