import fs from "node:fs";
import path from "node:path";
import type { Framework, PageInfo, PostInfo, PageContent, MetaTags, JsonLdSchema } from "../types/project.js";
import type { ProjectAdapter, PageMeta, PostMeta, FrameworkConfig } from "./adapter.js";

function findHtmlFiles(dir: string, base: string = ""): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(path.join(dir, base), { withFileTypes: true });
  for (const entry of entries) {
    const rel = path.join(base, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
      results.push(...findHtmlFiles(dir, rel));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      results.push(rel);
    }
  }
  return results;
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? match[1]!.trim() : null;
}

function extractMetaContent(html: string, nameOrProperty: string): string | null {
  // Match both name="..." and property="..."
  const namePattern = new RegExp(
    `<meta\\s+(?:[^>]*?)?(?:name|property)=["']${nameOrProperty}["']\\s+content=["']([^"']*)["'][^>]*>`,
    "i",
  );
  const match = html.match(namePattern);
  if (match) return match[1]!;

  // Try reversed attribute order: content before name
  const reversedPattern = new RegExp(
    `<meta\\s+(?:[^>]*?)?content=["']([^"']*)["']\\s+(?:name|property)=["']${nameOrProperty}["'][^>]*>`,
    "i",
  );
  const reversed = html.match(reversedPattern);
  return reversed ? reversed[1]! : null;
}

function extractCanonical(html: string): string | null {
  const match = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["'][^>]*>/i);
  if (match) return match[1]!;
  const reversed = html.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["'][^>]*>/i);
  return reversed ? reversed[1]! : null;
}

function extractJsonLd(html: string): JsonLdSchema[] {
  const schemas: JsonLdSchema[] = [];
  const regex = /<script\s+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]!) as Record<string, unknown>;
      const type = (data["@type"] as string) ?? "Unknown";
      schemas.push({ type, data });
    } catch {
      // invalid JSON-LD — skip
    }
  }
  return schemas;
}

function hasJsonLd(html: string): boolean {
  return /<script\s+type=["']application\/ld\+json["']/i.test(html);
}

export class StaticHtmlAdapter implements ProjectAdapter {
  readonly framework: Framework = "html";
  readonly version = "static";
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = path.resolve(directory);
  }

  async getPages(): Promise<PageInfo[]> {
    const files = findHtmlFiles(this.directory);
    return files.map((relPath) => {
      const absPath = path.join(this.directory, relPath);
      const html = fs.readFileSync(absPath, "utf-8");
      const title = extractTitle(html);
      const description = extractMetaContent(html, "description") ?? undefined;
      const hasSchema = hasJsonLd(html);
      const issues: string[] = [];

      if (!title) issues.push("missing title");
      if (!description) issues.push("missing meta description");
      if (!hasSchema) issues.push("missing schema markup");

      return {
        id: relPath,
        path: relPath,
        title: title ?? "(untitled)",
        description,
        hasSchema,
        issues,
      };
    });
  }

  async getBlogPosts(): Promise<PostInfo[]> {
    return [];
  }

  getContentDir(): string {
    return this.directory;
  }

  async readPage(id: string): Promise<PageContent> {
    const absPath = path.join(this.directory, id);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Page not found: ${id}`);
    }
    const raw = fs.readFileSync(absPath, "utf-8");
    return { id, path: id, raw, body: raw };
  }

  async writePage(id: string, content: string): Promise<void> {
    const absPath = path.join(this.directory, id);
    fs.writeFileSync(absPath, content, "utf-8");
  }

  async createPage(meta: PageMeta, body: string): Promise<string> {
    const relPath = path.normalize(meta.path);
    const absPath = path.join(this.directory, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${meta.title}</title>
  <meta name="description" content="${meta.description}">
</head>
<body>
${body}
</body>
</html>`;
    fs.writeFileSync(absPath, html, "utf-8");
    return relPath;
  }

  async createBlogPost(_meta: PostMeta, _content: string): Promise<string> {
    throw new Error("Static HTML adapter does not support blog post creation. Use createPage instead.");
  }

  async getMetaTags(id: string): Promise<MetaTags> {
    const { raw } = await this.readPage(id);
    return {
      title: extractTitle(raw) ?? "",
      description: extractMetaContent(raw, "description") ?? "",
      ogTitle: extractMetaContent(raw, "og:title") ?? undefined,
      ogDescription: extractMetaContent(raw, "og:description") ?? undefined,
      ogImage: extractMetaContent(raw, "og:image") ?? undefined,
      canonical: extractCanonical(raw) ?? undefined,
    };
  }

  async setMetaTags(id: string, meta: MetaTags): Promise<void> {
    let { raw } = await this.readPage(id);

    // Update or insert title
    if (/<title[^>]*>[\s\S]*?<\/title>/i.test(raw)) {
      raw = raw.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${meta.title}</title>`);
    } else {
      raw = raw.replace(/<head[^>]*>/i, `$&\n  <title>${meta.title}</title>`);
    }

    // Update or insert meta description
    const descPattern = /<meta\s+(?:[^>]*?)(?:name|property)=["']description["'][^>]*>/i;
    if (descPattern.test(raw)) {
      raw = raw.replace(descPattern, `<meta name="description" content="${meta.description}">`);
    } else {
      raw = raw.replace(/<\/title>/i, `$&\n  <meta name="description" content="${meta.description}">`);
    }

    await this.writePage(id, raw);
  }

  async getSchemaMarkup(id: string): Promise<JsonLdSchema[]> {
    const { raw } = await this.readPage(id);
    return extractJsonLd(raw);
  }

  async setSchemaMarkup(id: string, schemas: JsonLdSchema[]): Promise<void> {
    let { raw } = await this.readPage(id);

    // Remove existing JSON-LD scripts
    raw = raw.replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, "");

    // Build new JSON-LD script tags
    const scriptTags = schemas
      .map((s) => {
        const data = { "@type": s.type, ...s.data };
        return `  <script type="application/ld+json">\n  ${JSON.stringify(data)}\n  </script>`;
      })
      .join("\n");

    // Insert before </head>
    raw = raw.replace(/<\/head>/i, `${scriptTags}\n</head>`);

    await this.writePage(id, raw);
  }

  getBuildCommand(): string {
    return "";
  }

  getDevCommand(): string {
    return "npx serve .";
  }

  async getConfig(): Promise<FrameworkConfig> {
    return {
      framework: "html",
      version: "static",
      buildCommand: this.getBuildCommand(),
      devCommand: this.getDevCommand(),
      outputDir: ".",
    };
  }
}
