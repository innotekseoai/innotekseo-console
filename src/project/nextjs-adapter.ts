import fs from "node:fs";
import path from "node:path";
import type { Framework, PageInfo, PostInfo, PageContent, MetaTags, JsonLdSchema } from "../types/project.js";
import type { ProjectAdapter, PageMeta, PostMeta, FrameworkConfig } from "./adapter.js";

type RouterMode = "app" | "pages";

const PAGE_EXTENSIONS = [".tsx", ".jsx", ".ts", ".js"];
const BLOG_EXTENSIONS = [".md", ".mdx"];
const PAGES_ROUTER_EXCLUDED = ["_app", "_document", "_error"];

function findFiles(dir: string, extensions: string[], base: string = ""): string[] {
  const results: string[] = [];
  const fullPath = path.join(dir, base);
  if (!fs.existsSync(fullPath)) return results;
  const entries = fs.readdirSync(fullPath, { withFileTypes: true });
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

function parseNextVersion(directory: string): string {
  try {
    const pkgPath = path.join(directory, "package.json");
    if (!fs.existsSync(pkgPath)) return "unknown";
    const raw = fs.readFileSync(pkgPath, "utf-8");
    const pkg = JSON.parse(raw) as Record<string, Record<string, string> | undefined>;
    return pkg["dependencies"]?.["next"] ?? pkg["devDependencies"]?.["next"] ?? "unknown";
  } catch {
    return "unknown";
  }
}

function detectRouterMode(directory: string): RouterMode {
  // App Router takes priority if app/ directory exists
  if (fs.existsSync(path.join(directory, "app"))) return "app";
  if (fs.existsSync(path.join(directory, "src", "app"))) return "app";
  return "pages";
}

export class NextjsAdapter implements ProjectAdapter {
  readonly framework: Framework = "nextjs";
  readonly version: string;
  readonly routerMode: RouterMode;
  private readonly directory: string;

  constructor(directory: string) {
    this.directory = path.resolve(directory);
    this.version = parseNextVersion(this.directory);
    this.routerMode = detectRouterMode(this.directory);
  }

  private getAppDir(): string {
    if (fs.existsSync(path.join(this.directory, "src", "app"))) return path.join("src", "app");
    return "app";
  }

  private getPagesDir(): string {
    if (fs.existsSync(path.join(this.directory, "src", "pages"))) return path.join("src", "pages");
    return "pages";
  }

  async getPages(): Promise<PageInfo[]> {
    if (this.routerMode === "app") {
      return this.getAppRouterPages();
    }
    return this.getPagesRouterPages();
  }

  private getAppRouterPages(): PageInfo[] {
    const appDir = this.getAppDir();
    const allFiles = findFiles(this.directory, PAGE_EXTENSIONS, appDir);

    // Only page.* and layout.* files are pages in App Router
    const pageFiles = allFiles.filter((f) => {
      const basename = path.basename(f, path.extname(f));
      return basename === "page" || basename === "layout";
    });

    return pageFiles.map((relPath) => {
      const absPath = path.join(this.directory, relPath);
      const raw = fs.readFileSync(absPath, "utf-8");
      const meta = parseAppRouterMetadata(raw);
      const issues: string[] = [];

      if (!meta.title) issues.push("missing metadata title");
      if (!meta.description) issues.push("missing metadata description");
      if (meta.isDynamic) issues.push("uses dynamic generateMetadata — values not extractable");

      return {
        id: relPath,
        path: relPath,
        title: meta.title ?? "(untitled)",
        description: meta.description ?? undefined,
        hasSchema: hasJsonLdInJsx(raw),
        issues,
      };
    });
  }

  private getPagesRouterPages(): PageInfo[] {
    const pagesDir = this.getPagesDir();
    const allFiles = findFiles(this.directory, PAGE_EXTENSIONS, pagesDir);

    // Exclude _app, _document, _error, and api/ routes
    const pageFiles = allFiles.filter((f) => {
      const relToPages = path.relative(pagesDir, f);
      const basename = path.basename(f, path.extname(f));
      if (PAGES_ROUTER_EXCLUDED.includes(basename)) return false;
      if (relToPages.startsWith("api" + path.sep) || relToPages === "api") return false;
      return true;
    });

    return pageFiles.map((relPath) => {
      const absPath = path.join(this.directory, relPath);
      const raw = fs.readFileSync(absPath, "utf-8");
      const meta = parsePagesRouterHead(raw);
      const issues: string[] = [];

      if (!meta.title) issues.push("missing Head title");
      if (!meta.description) issues.push("missing Head description");

      return {
        id: relPath,
        path: relPath,
        title: meta.title ?? "(untitled)",
        description: meta.description ?? undefined,
        hasSchema: hasJsonLdInJsx(raw),
        issues,
      };
    });
  }

  async getBlogPosts(): Promise<PostInfo[]> {
    // Ordered from most specific to least specific — first match wins
    const candidateDirs = [
      path.join("content", "blog"),
      path.join("content", "posts"),
      "content",
      "posts",
    ];

    // Use the first directory that exists and contains blog files
    for (const contentDir of candidateDirs) {
      const files = findFiles(this.directory, BLOG_EXTENSIONS, contentDir);
      if (files.length === 0) continue;

      return files.map((relPath) => {
        const absPath = path.join(this.directory, relPath);
        const raw = fs.readFileSync(absPath, "utf-8");
        const { data } = parseMdxFrontmatter(raw);

        return {
          id: relPath,
          path: relPath,
          title: (data["title"] as string) ?? "(untitled)",
          description: (data["description"] as string) ?? undefined,
          hasSchema: false,
          issues: [],
          date: (data["date"] as string) ?? undefined,
          category: (data["category"] as string) ?? undefined,
          tags: (data["tags"] as string[]) ?? undefined,
        };
      });
    }

    return [];
  }

  getContentDir(): string {
    if (this.routerMode === "app") {
      return path.join(this.directory, this.getAppDir());
    }
    return path.join(this.directory, this.getPagesDir());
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

    let content: string;
    if (this.routerMode === "app") {
      content = `export const metadata = {
  title: "${meta.title}",
  description: "${meta.description}",
};

export default function Page() {
  return (
    <>
${body.split("\n").map((line) => `      ${line}`).join("\n")}
    </>
  );
}
`;
    } else {
      content = `import Head from "next/head";

export default function Page() {
  return (
    <>
      <Head>
        <title>${meta.title}</title>
        <meta name="description" content="${meta.description}" />
      </Head>
${body.split("\n").map((line) => `      ${line}`).join("\n")}
    </>
  );
}
`;
    }

    fs.writeFileSync(absPath, content, "utf-8");
    return relPath;
  }

  async createBlogPost(meta: PostMeta, content: string): Promise<string> {
    const relPath = path.normalize(meta.path);
    const absPath = path.join(this.directory, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });

    const lines = ["---", `title: "${meta.title}"`, `description: "${meta.description}"`];
    if (meta.date) lines.push(`date: "${meta.date}"`);
    if (meta.category) lines.push(`category: "${meta.category}"`);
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
    const { raw } = await this.readPage(id);

    if (this.routerMode === "app") {
      const meta = parseAppRouterMetadata(raw);
      return {
        title: meta.title ?? "",
        description: meta.description ?? "",
        ogTitle: meta.ogTitle ?? undefined,
        ogDescription: meta.ogDescription ?? undefined,
        ogImage: meta.ogImage ?? undefined,
      };
    }

    const meta = parsePagesRouterHead(raw);
    return {
      title: meta.title ?? "",
      description: meta.description ?? "",
      ogTitle: meta.ogTitle ?? undefined,
      ogDescription: meta.ogDescription ?? undefined,
      ogImage: meta.ogImage ?? undefined,
    };
  }

  async setMetaTags(id: string, meta: MetaTags): Promise<void> {
    const { raw } = await this.readPage(id);

    let updated: string;
    if (this.routerMode === "app") {
      updated = setAppRouterMetadata(raw, meta);
    } else {
      updated = setPagesRouterHead(raw, meta);
    }

    await this.writePage(id, updated);
  }

  async getSchemaMarkup(id: string): Promise<JsonLdSchema[]> {
    const { raw } = await this.readPage(id);
    return extractJsonLdFromJsx(raw);
  }

  async setSchemaMarkup(id: string, schemas: JsonLdSchema[]): Promise<void> {
    const { raw } = await this.readPage(id);
    const updated = setJsonLdInJsx(raw, schemas);
    await this.writePage(id, updated);
  }

  getBuildCommand(): string {
    return "next build";
  }

  getDevCommand(): string {
    return "next dev";
  }

  async getConfig(): Promise<FrameworkConfig> {
    return {
      framework: "nextjs",
      version: this.version,
      buildCommand: this.getBuildCommand(),
      devCommand: this.getDevCommand(),
      outputDir: ".next",
      contentDirs: this.routerMode === "app"
        ? [this.getAppDir()]
        : [this.getPagesDir()],
    };
  }
}

// --- Metadata parsing helpers ---

interface ParsedMeta {
  title: string | null;
  description: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImage?: string | null;
  isDynamic?: boolean;
}

/**
 * Parse `export const metadata = { ... }` from App Router files.
 * Uses regex — imperfect but practical for v1.
 */
export function parseAppRouterMetadata(source: string): ParsedMeta {
  // Check for dynamic generateMetadata
  if (/export\s+(async\s+)?function\s+generateMetadata/.test(source)) {
    return { title: null, description: null, isDynamic: true };
  }

  const metadataMatch = source.match(
    /export\s+const\s+metadata\s*(?::\s*[^=]+)?\s*=\s*(\{[\s\S]*?\n\})/,
  );
  if (!metadataMatch) {
    return { title: null, description: null };
  }

  const block = metadataMatch[1]!;

  const title = extractStringProperty(block, "title");
  const description = extractStringProperty(block, "description");

  // openGraph nested object
  const ogTitle = extractNestedStringProperty(block, "openGraph", "title") ?? title;
  const ogDescription = extractNestedStringProperty(block, "openGraph", "description") ?? description;
  const ogImageMatch = block.match(/images\s*:\s*\[?\s*["'`]([^"'`]+)["'`]/);
  const ogImage = ogImageMatch ? ogImageMatch[1]! : null;

  return { title, description, ogTitle, ogDescription, ogImage };
}

/**
 * Parse `<Head>` component content from Pages Router files.
 */
export function parsePagesRouterHead(source: string): ParsedMeta {
  const headMatch = source.match(/<Head[^>]*>([\s\S]*?)<\/Head>/);
  if (!headMatch) {
    return { title: null, description: null };
  }

  const headContent = headMatch[1]!;

  // Extract <title>...</title>
  const titleMatch = headContent.match(/<title[^>]*>([\s\S]*?)<\/title>/);
  const title = titleMatch ? titleMatch[1]!.trim() : null;

  // Extract <meta name="description" content="..." />
  const description = extractJsxMetaContent(headContent, "description");
  const ogTitle = extractJsxMetaProperty(headContent, "og:title");
  const ogDescription = extractJsxMetaProperty(headContent, "og:description");
  const ogImage = extractJsxMetaProperty(headContent, "og:image");

  return { title, description, ogTitle, ogDescription, ogImage };
}

function extractStringProperty(block: string, property: string): string | null {
  // Match: property: "value" or property: 'value' or property: `value`
  const regex = new RegExp(`${property}\\s*:\\s*["'\`]([^"'\`]*)["'\`]`);
  const match = block.match(regex);
  return match ? match[1]! : null;
}

function extractNestedStringProperty(block: string, parent: string, property: string): string | null {
  // Find the nested object block for parent
  const parentRegex = new RegExp(`${parent}\\s*:\\s*\\{([\\s\\S]*?)\\}`, "m");
  const parentMatch = block.match(parentRegex);
  if (!parentMatch) return null;
  return extractStringProperty(parentMatch[1]!, property);
}

function extractJsxMetaContent(headHtml: string, name: string): string | null {
  // JSX: <meta name="description" content="..." />
  const pattern = new RegExp(
    `<meta\\s+(?:[^>]*?)name=["']${name}["']\\s+content=["']([^"']*)["'][^>]*/?>`,
    "i",
  );
  const match = headHtml.match(pattern);
  if (match) return match[1]!;

  // Reversed attribute order
  const reversed = new RegExp(
    `<meta\\s+(?:[^>]*?)content=["']([^"']*)["']\\s+name=["']${name}["'][^>]*/?>`,
    "i",
  );
  const rev = headHtml.match(reversed);
  return rev ? rev[1]! : null;
}

function extractJsxMetaProperty(headHtml: string, property: string): string | null {
  const pattern = new RegExp(
    `<meta\\s+(?:[^>]*?)property=["']${property}["']\\s+content=["']([^"']*)["'][^>]*/?>`,
    "i",
  );
  const match = headHtml.match(pattern);
  if (match) return match[1]!;

  const reversed = new RegExp(
    `<meta\\s+(?:[^>]*?)content=["']([^"']*)["']\\s+property=["']${property}["'][^>]*/?>`,
    "i",
  );
  const rev = headHtml.match(reversed);
  return rev ? rev[1]! : null;
}

/**
 * Replace or insert `export const metadata` in App Router files.
 */
export function setAppRouterMetadata(source: string, meta: MetaTags): string {
  const metadataBlock = buildMetadataExport(meta);

  // Replace existing metadata export
  const existing = /export\s+const\s+metadata\s*(?::\s*[^=]+)?\s*=\s*\{[\s\S]*?\n\};?\s*\n/;
  if (existing.test(source)) {
    return source.replace(existing, metadataBlock + "\n");
  }

  // No existing metadata — insert at the top of the file (after imports)
  const lastImport = source.lastIndexOf("import ");
  if (lastImport !== -1) {
    const endOfImportLine = source.indexOf("\n", source.indexOf(";", lastImport));
    if (endOfImportLine !== -1) {
      return source.slice(0, endOfImportLine + 1) + "\n" + metadataBlock + "\n" + source.slice(endOfImportLine + 1);
    }
  }

  // No imports — prepend
  return metadataBlock + "\n\n" + source;
}

function buildMetadataExport(meta: MetaTags): string {
  const lines = [
    `export const metadata = {`,
    `  title: "${meta.title}",`,
    `  description: "${meta.description}",`,
  ];

  if (meta.ogTitle || meta.ogDescription || meta.ogImage) {
    lines.push(`  openGraph: {`);
    if (meta.ogTitle) lines.push(`    title: "${meta.ogTitle}",`);
    if (meta.ogDescription) lines.push(`    description: "${meta.ogDescription}",`);
    if (meta.ogImage) lines.push(`    images: ["${meta.ogImage}"],`);
    lines.push(`  },`);
  }

  if (meta.canonical) {
    lines.push(`  alternates: {`);
    lines.push(`    canonical: "${meta.canonical}",`);
    lines.push(`  },`);
  }

  lines.push(`};`);
  return lines.join("\n");
}

/**
 * Replace or insert `<Head>` content in Pages Router files.
 */
export function setPagesRouterHead(source: string, meta: MetaTags): string {
  const headContent = buildHeadContent(meta);

  // Replace existing <Head>...</Head>
  const headPattern = /(<Head[^>]*>)([\s\S]*?)(<\/Head>)/;
  if (headPattern.test(source)) {
    return source.replace(headPattern, `$1\n${headContent}\n      $3`);
  }

  // No Head — cannot insert without restructuring the component.
  // Return source unchanged (caller should handle).
  return source;
}

function buildHeadContent(meta: MetaTags): string {
  const lines = [
    `        <title>${meta.title}</title>`,
    `        <meta name="description" content="${meta.description}" />`,
  ];
  if (meta.ogTitle) lines.push(`        <meta property="og:title" content="${meta.ogTitle}" />`);
  if (meta.ogDescription) lines.push(`        <meta property="og:description" content="${meta.ogDescription}" />`);
  if (meta.ogImage) lines.push(`        <meta property="og:image" content="${meta.ogImage}" />`);
  if (meta.canonical) lines.push(`        <link rel="canonical" href="${meta.canonical}" />`);
  return lines.join("\n");
}

// --- JSON-LD helpers ---

/**
 * Detect JSON-LD in JSX: `<script type="application/ld+json" dangerouslySetInnerHTML=...`
 */
export function hasJsonLdInJsx(source: string): boolean {
  return /script\s+type=["']application\/ld\+json["']/i.test(source);
}

/**
 * Extract JSON-LD from JSX dangerouslySetInnerHTML patterns.
 * Matches: dangerouslySetInnerHTML={{ __html: '...' }} or JSON.stringify(...)
 */
export function extractJsonLdFromJsx(source: string): JsonLdSchema[] {
  const schemas: JsonLdSchema[] = [];

  // Pattern 1: dangerouslySetInnerHTML={{ __html: '...' }}
  const inlinePattern = /dangerouslySetInnerHTML=\{\{\s*__html:\s*['"`]([\s\S]*?)['"`]\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = inlinePattern.exec(source)) !== null) {
    try {
      const data = JSON.parse(match[1]!) as Record<string, unknown>;
      const type = (data["@type"] as string) ?? "Unknown";
      schemas.push({ type, data });
    } catch {
      // invalid JSON — skip
    }
  }

  // Pattern 2: dangerouslySetInnerHTML={{ __html: JSON.stringify({...}) }}
  const stringifyPattern = /dangerouslySetInnerHTML=\{\{\s*__html:\s*JSON\.stringify\(([\s\S]*?)\)\s*\}\}/g;
  while ((match = stringifyPattern.exec(source)) !== null) {
    try {
      // Attempt to parse the object literal as JSON (works for simple cases)
      const cleaned = match[1]!.trim();
      const data = JSON.parse(cleaned) as Record<string, unknown>;
      const type = (data["@type"] as string) ?? "Unknown";
      schemas.push({ type, data });
    } catch {
      // Object literal can't be parsed as JSON — skip
    }
  }

  return schemas;
}

/**
 * Set JSON-LD schemas in a JSX file.
 * Removes existing JSON-LD script tags and appends new ones before the last closing tag.
 */
export function setJsonLdInJsx(source: string, schemas: JsonLdSchema[]): string {
  // Remove existing JSON-LD script elements
  let updated = source.replace(
    /\s*<script\s+type=["']application\/ld\+json["'][^>]*dangerouslySetInnerHTML=\{\{[\s\S]*?\}\}\s*\/>\s*/g,
    "",
  );

  if (schemas.length === 0) return updated;

  // Build new JSON-LD script tags
  const scriptTags = schemas.map((s) => {
    const data = { "@type": s.type, ...s.data };
    const json = JSON.stringify(data);
    return `      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: '${json}' }} />`;
  }).join("\n");

  // Insert before the last closing fragment or div in the return
  const lastClosingTag = updated.lastIndexOf("</");
  if (lastClosingTag !== -1) {
    updated = updated.slice(0, lastClosingTag) + scriptTags + "\n" + updated.slice(lastClosingTag);
  } else {
    // Try before closing fragment </>
    const lastFragment = updated.lastIndexOf("/>");
    if (lastFragment !== -1) {
      updated = updated.slice(0, lastFragment) + scriptTags + "\n" + updated.slice(lastFragment);
    }
  }

  return updated;
}

// --- MDX frontmatter parsing ---

function parseMdxFrontmatter(raw: string): { data: Record<string, unknown>; content: string } {
  const fenceMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fenceMatch) {
    return { data: {}, content: raw };
  }

  const frontmatterBlock = fenceMatch[1]!;
  const data: Record<string, unknown> = {};

  // Simple YAML-like parsing for key: value pairs
  let currentKey = "";
  let arrayValues: string[] | null = null;

  for (const line of frontmatterBlock.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Array item: "  - value"
    if (trimmed.startsWith("- ") && arrayValues !== null) {
      arrayValues.push(trimmed.slice(2).replace(/^["']|["']$/g, ""));
      continue;
    }

    // Flush any array
    if (arrayValues !== null && currentKey) {
      data[currentKey] = arrayValues;
      arrayValues = null;
    }

    // Key: value
    const kvMatch = trimmed.match(/^(\w+)\s*:\s*(.*)/);
    if (kvMatch) {
      currentKey = kvMatch[1]!;
      const value = kvMatch[2]!.trim();
      if (value === "") {
        // Might be start of array
        arrayValues = [];
      } else {
        data[currentKey] = value.replace(/^["']|["']$/g, "");
      }
    }
  }

  // Flush final array
  if (arrayValues !== null && currentKey) {
    data[currentKey] = arrayValues;
  }

  const contentStart = raw.indexOf("---", 3);
  const content = contentStart !== -1 ? raw.slice(contentStart + 3).trim() : raw;

  return { data, content };
}
