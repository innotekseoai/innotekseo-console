import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { AstroAdapter } from "../../src/project/astro-adapter.js";

function setupAstroProject(dir: string): void {
  // package.json
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ dependencies: { astro: "^5.7.0" } }),
  );

  // astro.config.mjs
  fs.writeFileSync(
    path.join(dir, "astro.config.mjs"),
    'import { defineConfig } from "astro/config";\nexport default defineConfig({});',
  );

  // src/pages/
  fs.mkdirSync(path.join(dir, "src", "pages"), { recursive: true });

  // Index page (.astro)
  fs.writeFileSync(
    path.join(dir, "src", "pages", "index.astro"),
    `---
title: "Home"
description: "Welcome to Astro"
---
<html>
<head>
  <title>{frontmatter.title}</title>
  <meta name="description" content={frontmatter.description}>
</head>
<body>
  <h1>Home</h1>
</body>
</html>`,
  );

  // About page (.astro, no frontmatter)
  fs.writeFileSync(
    path.join(dir, "src", "pages", "about.astro"),
    `<html>
<head><title>About</title></head>
<body><p>About us</p></body>
</html>`,
  );

  // Blog directory with .md posts
  fs.mkdirSync(path.join(dir, "src", "content", "blog"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "src", "content", "blog", "first-post.md"),
    `---
title: "First Post"
description: "My first blog post"
date: "2026-01-15"
category: "SEO"
tags:
  - seo
  - local
---

# First Post

This is the body of the post.`,
  );

  fs.writeFileSync(
    path.join(dir, "src", "content", "blog", "second-post.mdx"),
    `---
title: "Second Post"
description: "Using MDX"
date: "2026-02-01"
---

# Second Post

MDX content here.`,
  );
}

describe("AstroAdapter", () => {
  let tmpDir: string;
  let adapter: AstroAdapter;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-astro-"));
    setupAstroProject(tmpDir);
    adapter = new AstroAdapter(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("has correct framework and version", () => {
    expect(adapter.framework).toBe("astro");
    expect(adapter.version).toBe("^5.7.0");
  });

  it("getContentDir returns src/pages", () => {
    expect(adapter.getContentDir()).toBe(path.join(tmpDir, "src", "pages"));
  });

  describe("getPages", () => {
    it("finds .astro files in src/pages", async () => {
      const pages = await adapter.getPages();
      expect(pages.length).toBeGreaterThanOrEqual(2);
      const paths = pages.map((p) => p.path);
      expect(paths).toContain(path.join("src", "pages", "index.astro"));
      expect(paths).toContain(path.join("src", "pages", "about.astro"));
    });

    it("extracts title from frontmatter", async () => {
      const pages = await adapter.getPages();
      const index = pages.find((p) => p.path.endsWith("index.astro"));
      expect(index?.title).toBe("Home");
    });

    it("extracts description from frontmatter", async () => {
      const pages = await adapter.getPages();
      const index = pages.find((p) => p.path.endsWith("index.astro"));
      expect(index?.description).toBe("Welcome to Astro");
    });

    it("reports missing frontmatter fields as issues", async () => {
      const pages = await adapter.getPages();
      const about = pages.find((p) => p.path.endsWith("about.astro"));
      expect(about?.issues).toContain("missing frontmatter title");
      expect(about?.issues).toContain("missing frontmatter description");
    });
  });

  describe("getBlogPosts", () => {
    it("finds blog posts in src/content/blog", async () => {
      const posts = await adapter.getBlogPosts();
      expect(posts).toHaveLength(2);
    });

    it("extracts post metadata from frontmatter", async () => {
      const posts = await adapter.getBlogPosts();
      const first = posts.find((p) => p.path.endsWith("first-post.md"));
      expect(first?.title).toBe("First Post");
      expect(first?.description).toBe("My first blog post");
      expect(first?.date).toBe("2026-01-15");
      expect(first?.category).toBe("SEO");
      expect(first?.tags).toEqual(["seo", "local"]);
    });

    it("finds .mdx files", async () => {
      const posts = await adapter.getBlogPosts();
      const second = posts.find((p) => p.path.endsWith("second-post.mdx"));
      expect(second?.title).toBe("Second Post");
    });
  });

  describe("readPage", () => {
    it("returns page content with frontmatter parsed", async () => {
      const content = await adapter.readPage(path.join("src", "pages", "index.astro"));
      expect(content.id).toBe(path.join("src", "pages", "index.astro"));
      expect(content.raw).toContain("title:");
      expect(content.frontmatter?.["title"]).toBe("Home");
      expect(content.body).toContain("<h1>Home</h1>");
    });

    it("handles pages without frontmatter", async () => {
      const content = await adapter.readPage(path.join("src", "pages", "about.astro"));
      expect(content.frontmatter).toEqual({});
      expect(content.body).toContain("About us");
    });

    it("throws for nonexistent page", async () => {
      await expect(adapter.readPage("src/pages/missing.astro")).rejects.toThrow();
    });
  });

  describe("writePage", () => {
    it("writes content to file", async () => {
      const pagePath = path.join("src", "pages", "index.astro");
      const newContent = "---\ntitle: Updated\n---\n<p>New</p>";
      await adapter.writePage(pagePath, newContent);
      const raw = fs.readFileSync(path.join(tmpDir, pagePath), "utf-8");
      expect(raw).toBe(newContent);
    });
  });

  describe("createPage", () => {
    it("creates a new .astro page with frontmatter", async () => {
      const id = await adapter.createPage(
        { title: "Contact", description: "Get in touch", path: "src/pages/contact.astro" },
        "<h1>Contact</h1>",
      );
      expect(id).toBe(path.join("src", "pages", "contact.astro"));
      const raw = fs.readFileSync(path.join(tmpDir, "src", "pages", "contact.astro"), "utf-8");
      expect(raw).toContain("title: Contact");
      expect(raw).toContain("description: Get in touch");
      expect(raw).toContain("<h1>Contact</h1>");
    });
  });

  describe("createBlogPost", () => {
    it("creates a new .md blog post with frontmatter", async () => {
      const id = await adapter.createBlogPost(
        {
          title: "New Post",
          description: "A new post",
          path: "src/content/blog/new-post.md",
          date: "2026-03-30",
          category: "Tech",
          tags: ["ai", "seo"],
        },
        "# New Post\n\nContent here.",
      );
      expect(id).toBe(path.join("src", "content", "blog", "new-post.md"));
      const raw = fs.readFileSync(path.join(tmpDir, "src", "content", "blog", "new-post.md"), "utf-8");
      expect(raw).toContain("title: New Post");
      expect(raw).toContain('date: "2026-03-30"');
      expect(raw).toContain("# New Post");
    });
  });

  describe("getMetaTags", () => {
    it("returns meta tags from frontmatter", async () => {
      const meta = await adapter.getMetaTags(path.join("src", "pages", "index.astro"));
      expect(meta.title).toBe("Home");
      expect(meta.description).toBe("Welcome to Astro");
    });
  });

  describe("setMetaTags", () => {
    it("updates frontmatter title and description", async () => {
      const pagePath = path.join("src", "pages", "index.astro");
      await adapter.setMetaTags(pagePath, {
        title: "Updated Home",
        description: "Updated welcome",
      });
      const content = await adapter.readPage(pagePath);
      expect(content.frontmatter?.["title"]).toBe("Updated Home");
      expect(content.frontmatter?.["description"]).toBe("Updated welcome");
    });
  });

  describe("framework config", () => {
    it("returns correct build and dev commands", () => {
      expect(adapter.getBuildCommand()).toBe("astro build");
      expect(adapter.getDevCommand()).toBe("astro dev");
    });

    it("getConfig returns Astro config", async () => {
      const config = await adapter.getConfig();
      expect(config.framework).toBe("astro");
      expect(config.version).toBe("^5.7.0");
      expect(config.outputDir).toBe("dist");
      expect(config.contentDirs).toContain(path.join("src", "pages"));
      expect(config.contentDirs).toContain(path.join("src", "content"));
    });
  });
});
