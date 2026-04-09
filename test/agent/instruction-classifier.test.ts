import { describe, it, expect } from "vitest";
import { classifyInstructions, rebuildEditInstructions } from "../../src/agent/instruction-classifier.js";

describe("InstructionClassifier", () => {
  it("classifies edit items with Before/After blocks", () => {
    const md = `### Change 1 — Fix meta description

**File:** \`src/pages/about.astro\`
**Action:** Update title

**Before (old_text for edit_file):**
\`\`\`astro
const title = "Old";
\`\`\`

**After (new_text for edit_file):**
\`\`\`astro
const title = "New";
\`\`\`
`;
    const result = classifyInstructions(md);
    expect(result.edits).toHaveLength(1);
    expect(result.contentCreations).toHaveLength(0);
    expect(result.blogPosts).toHaveLength(0);
    expect(result.edits[0]!.filePath).toBe("src/pages/about.astro");
    expect(result.edits[0]!.type).toBe("edit");
  });

  it("classifies content-creation items", () => {
    const md = `### Change 1 — Create FAQ section

**File:** \`src/pages/faq.astro\`
**Action:** Create new FAQ page with common questions

Key Topics: pricing, support, SLA
`;
    const result = classifyInstructions(md);
    expect(result.contentCreations).toHaveLength(1);
    expect(result.edits).toHaveLength(0);
    expect(result.contentCreations[0]!.type).toBe("content-creation");
  });

  it("classifies blog post items", () => {
    const md = `### Change 1 — Write blog post about cloud migration

**File:** \`src/pages/blog/cloud-migration.astro\`
**Action:** Generate a how-to guide blog post
`;
    const result = classifyInstructions(md);
    expect(result.blogPosts).toHaveLength(1);
    expect(result.blogPosts[0]!.type).toBe("blog-post");
  });

  it("classifies items under Blog Post Recommendations header", () => {
    const md = `## Blog Post Recommendations

### Blog 1 — Case study: Cloud migration

**Target File:** \`src/pages/blog/case-study.astro\`
**Title:** "Cloud Migration Case Study"
`;
    const result = classifyInstructions(md);
    expect(result.blogPosts).toHaveLength(1);
  });

  it("handles mixed instructions", () => {
    const md = `### Change 1 — Fix title

**File:** \`src/pages/about.astro\`

**Before (old_text):**
\`\`\`
old
\`\`\`

**After (new_text):**
\`\`\`
new
\`\`\`

### Change 2 — Add FAQ section

**File:** \`src/pages/services/faq.astro\`
**Action:** Create new FAQ page

### Change 3 — Write blog post

**File:** \`src/pages/blog/guide.astro\`
**Action:** Write a blog post about best practices
`;
    const result = classifyInstructions(md);
    expect(result.edits).toHaveLength(1);
    expect(result.contentCreations).toHaveLength(1);
    expect(result.blogPosts).toHaveLength(1);
  });

  it("returns empty arrays for no instructions", () => {
    const result = classifyInstructions("# No changes needed\n\nEverything looks good.");
    expect(result.edits).toHaveLength(0);
    expect(result.contentCreations).toHaveLength(0);
    expect(result.blogPosts).toHaveLength(0);
  });

  it("rebuildEditInstructions re-numbers changes", () => {
    const edits = [
      { index: 3, title: "Fix schema", filePath: "a.astro", type: "edit" as const, rawMarkdown: "### Change 3 — Fix schema\n\ncontent" },
      { index: 5, title: "Fix meta", filePath: "b.astro", type: "edit" as const, rawMarkdown: "### Change 5 — Fix meta\n\ncontent" },
    ];
    const result = rebuildEditInstructions(edits);
    expect(result).toContain("### Change 1");
    expect(result).toContain("### Change 2");
    expect(result).not.toContain("### Change 3");
    expect(result).not.toContain("### Change 5");
  });
});
