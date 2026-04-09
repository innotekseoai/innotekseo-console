/**
 * Parses remediation-instructions.md and classifies each change
 * as an edit, content-creation, or blog-post recommendation.
 */

export interface ClassifiedInstruction {
  index: number;
  title: string;
  filePath: string;
  type: "edit" | "content-creation" | "blog-post";
  rawMarkdown: string;
}

export interface ClassificationResult {
  edits: ClassifiedInstruction[];
  contentCreations: ClassifiedInstruction[];
  blogPosts: ClassifiedInstruction[];
}

const BLOG_KEYWORDS = /\bblog\b|blog[- ]?post|article|insight|guide|how[- ]to|case[- ]study|case[- ]studies/i;
const CONTENT_CREATION_KEYWORDS = /\bcreate\b|\bgenerate\b|\bwrite new\b|\badd new\b|\bnew page\b|\bnew section\b|\bexpand\b|\bFAQ\b/i;

/**
 * Classify instructions from a remediation-instructions.md file.
 */
export function classifyInstructions(md: string): ClassificationResult {
  const result: ClassificationResult = { edits: [], contentCreations: [], blogPosts: [] };

  // Split by change headers: "### Change N" or "### Content N" or "### Blog N"
  const changePattern = /^###\s+(Change|Content|Blog(?:\s*Post)?)\s+(\d+)\s*[—–-]\s*(.*)/gm;
  const sections: Array<{ index: number; title: string; start: number }> = [];

  let match: RegExpExecArray | null;
  while ((match = changePattern.exec(md)) !== null) {
    sections.push({
      index: parseInt(match[2]!, 10),
      title: match[3]!.trim(),
      start: match.index,
    });
  }

  // Also check for "New Content Recommendations" section
  const contentSectionMatch = md.match(/^##\s+New Content Recommendations/m);
  const blogSectionMatch = md.match(/^##\s+Blog Post Recommendations/m);

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i]!;
    const nextStart = i + 1 < sections.length ? sections[i + 1]!.start : md.length;
    const rawMarkdown = md.slice(section.start, nextStart).trim();

    // Extract file path
    const fileMatch = rawMarkdown.match(/\*\*(?:File|Target File):\*\*\s*`?([^\n`]+)`?/);
    const filePath = fileMatch?.[1]?.trim() ?? "";

    // Classify
    const type = classifySection(rawMarkdown, section.title, filePath, contentSectionMatch?.index, blogSectionMatch?.index, section.start);

    const instruction: ClassifiedInstruction = {
      index: section.index,
      title: section.title,
      filePath,
      type,
      rawMarkdown,
    };

    switch (type) {
      case "edit": result.edits.push(instruction); break;
      case "content-creation": result.contentCreations.push(instruction); break;
      case "blog-post": result.blogPosts.push(instruction); break;
    }
  }

  return result;
}

function classifySection(
  rawMarkdown: string,
  title: string,
  _filePath: string,
  contentSectionStart: number | undefined,
  blogSectionStart: number | undefined,
  sectionStart: number,
): "edit" | "content-creation" | "blog-post" {
  // Check if this section is under a content/blog header
  if (blogSectionStart !== undefined && sectionStart > blogSectionStart) return "blog-post";
  if (contentSectionStart !== undefined && sectionStart > contentSectionStart) return "content-creation";

  // Check for Before/After code blocks — indicates an edit
  const hasBeforeBlock = /\*\*Before\b/.test(rawMarkdown);
  const hasAfterBlock = /\*\*After\b/.test(rawMarkdown);
  if (hasBeforeBlock && hasAfterBlock) return "edit";

  // Check title and content for blog/content keywords
  const combinedText = `${title}\n${rawMarkdown}`;
  if (BLOG_KEYWORDS.test(combinedText)) return "blog-post";
  if (CONTENT_CREATION_KEYWORDS.test(combinedText)) return "content-creation";

  // Check action field
  const actionMatch = rawMarkdown.match(/\*\*Action:\*\*\s*(.*)/i);
  if (actionMatch) {
    const action = actionMatch[1]!;
    if (BLOG_KEYWORDS.test(action)) return "blog-post";
    if (CONTENT_CREATION_KEYWORDS.test(action)) return "content-creation";
  }

  // Default: if it has code blocks, it's an edit; otherwise content-creation
  if (rawMarkdown.includes("```")) return "edit";
  return "content-creation";
}

/**
 * Rebuild a remediation-instructions.md containing only edit items.
 */
export function rebuildEditInstructions(edits: ClassifiedInstruction[]): string {
  if (edits.length === 0) return "";
  return edits.map((e, i) => {
    // Re-number the changes
    return e.rawMarkdown.replace(/^###\s+(Change|Content)\s+\d+/, `### Change ${i + 1}`);
  }).join("\n\n");
}

/**
 * Format a content-creation item as a prompt for the content worker.
 */
export function buildContentCreationPrompt(item: ClassifiedInstruction): string {
  return `Create the following content based on analysis recommendations:

**Target file:** ${item.filePath}
**Description:** ${item.title}

${item.rawMarkdown}

INSTRUCTIONS:
1. Read 1-2 existing pages of the same type in this project to match format, style, and frontmatter
2. Generate content that matches the site's brand voice and existing patterns
3. Include JSON-LD schema appropriate for the content type
4. Write the file using write_file
5. Update public/llms.txt if it exists (add a descriptive entry)
6. Run "npm run build" via run_shell to verify the build passes

Write content that is genuinely useful to readers — not SEO filler. Use real facts from the site.`;
}

/**
 * Format a blog-post item as a prompt for the content worker (newBlog style).
 */
export function buildBlogPostPrompt(item: ClassifiedInstruction): string {
  return `Write a new blog post based on this recommendation:

**Target file:** ${item.filePath || "(choose a path matching existing blog structure)"}
**Topic:** ${item.title}

${item.rawMarkdown}

WORKFLOW:
1. Run scan_project to see existing pages and blog structure
2. Read 1-2 existing blog posts (or pages) to learn frontmatter format, imports, and style
3. Read seo.md for content quality rules
4. Generate the blog post:
   - Match existing frontmatter format exactly
   - H1 includes brand name naturally
   - 400-800 words with genuine insights and actionable advice
   - Include JSON-LD Article schema with datePublished, author, publisher
   - Write in the site's brand voice
5. Write the file using write_file
6. Update public/llms.txt with a descriptive entry
7. Run "npm run build" to verify

Make this content genuinely valuable — real expertise, not generic filler.`;
}
