import type { ProjectAdapter } from "./adapter.js";
import type { PageInfo, PostInfo, JsonLdSchema } from "../types/project.js";

const MAX_LISTED_PAGES = 50;

function formatPageLine(page: PageInfo, schemas: JsonLdSchema[]): string {
  const parts: string[] = [`${page.path} (title: "${page.title}"`];

  if (page.description) {
    const desc = page.description.length > 60 ? page.description.slice(0, 57) + "..." : page.description;
    parts.push(`desc: "${desc}"`);
  }

  if (schemas.length > 0) {
    const types = schemas.map((s) => s.type).join(", ");
    parts.push(`schema: ${types}`);
  }

  if (page.issues.length > 0) {
    parts.push(`issues: ${page.issues.join(", ")}`);
  }

  return parts.join(", ") + ")";
}

function formatPostLine(post: PostInfo): string {
  const parts: string[] = [`${post.path} (title: "${post.title}"`];
  if (post.date) parts.push(`date: ${post.date}`);
  if (post.category) parts.push(`cat: ${post.category}`);
  if (post.issues.length > 0) parts.push(`issues: ${post.issues.join(", ")}`);
  return parts.join(", ") + ")";
}

export async function buildContextMap(projectName: string, adapter: ProjectAdapter): Promise<string> {
  const [pages, posts, config] = await Promise.all([
    adapter.getPages(),
    adapter.getBlogPosts(),
    adapter.getConfig(),
  ]);

  // Fetch schemas for each page (best-effort, skip on error)
  const pageSchemas = new Map<string, JsonLdSchema[]>();
  for (const page of pages) {
    try {
      const schemas = await adapter.getSchemaMarkup(page.id);
      if (schemas.length > 0) pageSchemas.set(page.id, schemas);
    } catch {
      // skip
    }
  }

  const lines: string[] = [];

  // Header
  lines.push(`# Project: ${projectName}`);
  lines.push(`Framework: ${config.framework} (${config.version})`);
  lines.push(`Pages: ${pages.length} | Blog posts: ${posts.length}`);
  lines.push(`Content dir: ${adapter.getContentDir()}`);
  if (config.buildCommand) lines.push(`Build: ${config.buildCommand}`);
  if (config.devCommand) lines.push(`Dev: ${config.devCommand}`);

  // Pages section
  if (pages.length > 0) {
    lines.push("");
    lines.push("## Pages:");
    const listed = pages.slice(0, MAX_LISTED_PAGES);
    for (const page of listed) {
      const schemas = pageSchemas.get(page.id) ?? [];
      lines.push(formatPageLine(page, schemas));
    }
    if (pages.length > MAX_LISTED_PAGES) {
      lines.push(`... and ${pages.length - MAX_LISTED_PAGES} more pages`);
    }
  }

  // Blog posts section
  if (posts.length > 0) {
    lines.push("");
    lines.push("## Blog Posts:");
    const listed = posts.slice(0, MAX_LISTED_PAGES);
    for (const post of listed) {
      lines.push(formatPostLine(post));
    }
    if (posts.length > MAX_LISTED_PAGES) {
      lines.push(`... and ${posts.length - MAX_LISTED_PAGES} more posts`);
    }
  }

  return lines.join("\n");
}
