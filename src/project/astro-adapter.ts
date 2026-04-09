import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import type { Framework, PageInfo, PostInfo, PageContent, MetaTags, JsonLdSchema } from "../types/project.js";
import type { ProjectAdapter, PageMeta, PostMeta, FrameworkConfig } from "./adapter.js";

const CONTENT_EXTENSIONS = [".astro", ".md", ".mdx"];
const BLOG_EXTENSIONS = [".md", ".mdx"];

function findFiles(dir: string, extensions: string[], base: string = ""): string[] {
  const results: string[] = [];
  if (!fs.existsSync(path.join(dir, base))) return results;
  const entries = fs.readdirSync(path.join(dir, base), { withFileTypes: true });
  for (const entry of entries) {
    const rel = path.join(base, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
      results.push(...findFiles(dir, extensions, rel));
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(rel);
    }
  }
  return results;
}

function parseAstroVersion(directory: string): string {
  try {
    const pkgPath = path.join(directory, "package.json");
    if (!fs.existsSync(pkgPath)) return "unknown";
    const raw = fs.readFileSync(pkgPath, "utf-8");
    const pkg = JSON.parse(raw) as Record<string, Record<string, string> | undefined>;
    return pkg["dependencies"]?.["astro"] ?? pkg["devDependencies"]?.["astro"] ?? "unknown";
  } catch {
    return "unknown";
  }
}

function parseFrontmatter(raw: string, filePath: string): { data: Record<string, unknown>; content: string } {
  const isAstro = filePath.endsWith(".astro");

  if (isAstro) {
    // Astro frontmatter is JavaScript/TypeScript between --- fences, not YAML.
    // Extract `export const title = "..."` and `export const description = "..."`.
    const fenceMatch = raw.match(/^---\s*\n([\s\S]*?)\n---/);
    const frontmatterBlock = fenceMatch?.[1] ?? "";
    const content = fenceMatch ? raw.slice(fenceMatch[0].length) : raw;

    const data: Record<string, unknown> = {};

    // Match: export const key = "value" or export const key = 'value'
    const exportRegex = /export\s+const\s+(\w+)\s*=\s*(?:"([^"]*?)"|'([^']*?)'|`([^`]*?)`)/g;
    let match;
    while ((match = exportRegex.exec(frontmatterBlock)) !== null) {
      const key = match[1]!;
      const value = match[2] ?? match[3] ?? match[4] ?? "";
      data[key] = value;
    }

    // Also check for const key = "value" (without export)
    const constRegex = /(?<!export\s+)const\s+(title|description)\s*=\s*(?:"([^"]*?)"|'([^']*?)'|`([^`]*?)`)/g;
    while ((match = constRegex.exec(frontmatterBlock)) !== null) {
      const key = match[1]!;
      if (!(key in data)) {
        data[key] = match[2] ?? match[3] ?? match[4] ?? "";
      }
    }

    // Also check for YAML-style: title: "value", title: 'value', or title: value (unquoted)
    const yamlRegex = /^(title|description)\s*[:=]\s*(?:"([^"]*?)"|'([^']*?)'|\u201c([^\u201d]*?)\u201d|(.+))/gm;
    while ((match = yamlRegex.exec(frontmatterBlock)) !== null) {
      const key = match[1]!;
      if (!(key in data)) {
        data[key] = (match[2] ?? match[3] ?? match[4] ?? match[5] ?? "").trim();
      }
    }

    // Check for JSON-LD schema objects in the frontmatter
    if (frontmatterBlock.includes('"@type"') || frontmatterBlock.includes("'@type'")) {
      data["_hasSchema"] = true;
    }

    return { data, content };
  }

  // For .md/.mdx files, use gray-matter (YAML frontmatter)
  try {
    const parsed = matter(raw);
    return { data: parsed.data as Record<string, unknown>, content: parsed.content };
  } catch {
    return { data: {}, content: raw };
  }
}

export class AstroAdapter implements ProjectAdapter {
  readonly framework: Framework = "astro";
  readonly version: string;
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = path.resolve(directory);
    this.version = parseAstroVersion(this.directory);
  }

  async getPages(): Promise<PageInfo[]> {
    const pagesDir = path.join("src", "pages");
    const files = findFiles(this.directory, CONTENT_EXTENSIONS, pagesDir);
    return files.map((relPath) => {
      const absPath = path.join(this.directory, relPath);
      const raw = fs.readFileSync(absPath, "utf-8");
      const { data } = parseFrontmatter(raw, relPath);
      const title = (data["title"] as string) ?? null;
      const description = (data["description"] as string) ?? undefined;
      const hasSchema = !!(data["_hasSchema"]);
      const issues: string[] = [];

      if (!title) issues.push("missing frontmatter title");
      if (!description) issues.push("missing frontmatter description");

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
    const contentDirs = [
      path.join("src", "content", "blog"),
      path.join("src", "content", "posts"),
    ];

    const posts: PostInfo[] = [];
    for (const contentDir of contentDirs) {
      const files = findFiles(this.directory, BLOG_EXTENSIONS, contentDir);
      for (const relPath of files) {
        const absPath = path.join(this.directory, relPath);
        const raw = fs.readFileSync(absPath, "utf-8");
        const { data } = parseFrontmatter(raw, relPath);

        posts.push({
          id: relPath,
          path: relPath,
          title: (data["title"] as string) ?? "(untitled)",
          description: (data["description"] as string) ?? undefined,
          hasSchema: false,
          issues: [],
          date: (data["date"] as string) ?? undefined,
          category: (data["category"] as string) ?? undefined,
          tags: (data["tags"] as string[]) ?? undefined,
        });
      }
    }
    return posts;
  }

  getContentDir(): string {
    return path.join(this.directory, "src", "pages");
  }

  async readPage(id: string): Promise<PageContent> {
    const absPath = path.join(this.directory, id);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Page not found: ${id}`);
    }
    const raw = fs.readFileSync(absPath, "utf-8");
    const { data, content } = parseFrontmatter(raw, id);
    return {
      id,
      path: id,
      raw,
      frontmatter: Object.keys(data).length > 0 ? data : {},
      body: content,
    };
  }

  async writePage(id: string, content: string): Promise<void> {
    const absPath = path.join(this.directory, id);
    fs.writeFileSync(absPath, content, "utf-8");
  }

  async createPage(meta: PageMeta, body: string): Promise<string> {
    const relPath = path.normalize(meta.path);
    const absPath = path.join(this.directory, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });

    const frontmatter = [
      "---",
      `title: ${meta.title}`,
      `description: ${meta.description}`,
      "---",
    ].join("\n");

    fs.writeFileSync(absPath, `${frontmatter}\n${body}\n`, "utf-8");
    return relPath;
  }

  async createBlogPost(meta: PostMeta, content: string): Promise<string> {
    const relPath = path.normalize(meta.path);
    const absPath = path.join(this.directory, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });

    const lines = ["---", `title: ${meta.title}`, `description: ${meta.description}`];
    if (meta.date) lines.push(`date: "${meta.date}"`);
    if (meta.category) lines.push(`category: ${meta.category}`);
    if (meta.tags && meta.tags.length > 0) {
      lines.push("tags:");
      for (const tag of meta.tags) {
        lines.push(`  - ${tag}`);
      }
    }
    lines.push("---");

    fs.writeFileSync(absPath, `${lines.join("\n")}\n\n${content}\n`, "utf-8");
    return relPath;
  }

  async getMetaTags(id: string): Promise<MetaTags> {
    const { frontmatter } = await this.readPage(id);
    return {
      title: (frontmatter?.["title"] as string) ?? "",
      description: (frontmatter?.["description"] as string) ?? "",
      ogTitle: (frontmatter?.["ogTitle"] as string) ?? undefined,
      ogDescription: (frontmatter?.["ogDescription"] as string) ?? undefined,
      ogImage: (frontmatter?.["ogImage"] as string) ?? undefined,
      canonical: (frontmatter?.["canonical"] as string) ?? undefined,
    };
  }

  async setMetaTags(id: string, meta: MetaTags): Promise<void> {
    const absPath = path.join(this.directory, id);
    const raw = fs.readFileSync(absPath, "utf-8");
    const { data, content } = parseFrontmatter(raw, id);

    data["title"] = meta.title;
    data["description"] = meta.description;
    if (meta.ogTitle) data["ogTitle"] = meta.ogTitle;
    if (meta.ogDescription) data["ogDescription"] = meta.ogDescription;
    if (meta.ogImage) data["ogImage"] = meta.ogImage;
    if (meta.canonical) data["canonical"] = meta.canonical;

    const updated = matter.stringify(content, data);
    fs.writeFileSync(absPath, updated, "utf-8");
  }

  async getSchemaMarkup(_id: string): Promise<JsonLdSchema[]> {
    // Astro typically uses components for JSON-LD, not inline scripts in content files.
    // Schema detection in .astro files requires AST parsing — deferred to a later plan.
    return [];
  }

  async setSchemaMarkup(_id: string, _schemas: JsonLdSchema[]): Promise<void> {
    throw new Error("Setting schema markup in Astro files requires component injection — not yet supported");
  }

  getBuildCommand(): string {
    return "astro build";
  }

  getDevCommand(): string {
    return "astro dev";
  }

  async getConfig(): Promise<FrameworkConfig> {
    return {
      framework: "astro",
      version: this.version,
      buildCommand: this.getBuildCommand(),
      devCommand: this.getDevCommand(),
      outputDir: "dist",
      contentDirs: [path.join("src", "pages"), path.join("src", "content")],
    };
  }
}
