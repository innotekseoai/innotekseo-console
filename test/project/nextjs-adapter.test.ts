import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { NextjsAdapter } from "../../src/project/nextjs-adapter.js";
import { createProjectContext } from "../../src/project/index.js";

function setupNextjsAppRouterProject(dir: string): void {
  // package.json
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ dependencies: { next: "^14.2.0", react: "^18.3.0" } }),
  );

  // next.config.mjs
  fs.writeFileSync(
    path.join(dir, "next.config.mjs"),
    "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\nexport default nextConfig;\n",
  );

  // app/ directory (App Router)
  fs.mkdirSync(path.join(dir, "app"), { recursive: true });
  fs.mkdirSync(path.join(dir, "app", "about"), { recursive: true });

  // Root layout
  fs.writeFileSync(
    path.join(dir, "app", "layout.tsx"),
    `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
  );

  // Home page with static metadata
  fs.writeFileSync(
    path.join(dir, "app", "page.tsx"),
    `export const metadata = {
  title: "Home",
  description: "Welcome to our site",
};

export default function HomePage() {
  return <h1>Home</h1>;
}
`,
  );

  // About page with no metadata
  fs.writeFileSync(
    path.join(dir, "app", "about", "page.tsx"),
    `export default function AboutPage() {
  return <h1>About</h1>;
}
`,
  );
}

function setupNextjsPagesRouterProject(dir: string): void {
  // package.json
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ dependencies: { next: "^13.5.0", react: "^18.2.0" } }),
  );

  // next.config.js
  fs.writeFileSync(
    path.join(dir, "next.config.js"),
    "/** @type {import('next').NextConfig} */\nmodule.exports = {};\n",
  );

  // pages/ directory (Pages Router)
  fs.mkdirSync(path.join(dir, "pages"), { recursive: true });
  fs.mkdirSync(path.join(dir, "pages", "about"), { recursive: true });
  fs.mkdirSync(path.join(dir, "pages", "api"), { recursive: true });

  // _app.tsx
  fs.writeFileSync(
    path.join(dir, "pages", "_app.tsx"),
    `import type { AppProps } from "next/app";
export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
`,
  );

  // Index page with Head
  fs.writeFileSync(
    path.join(dir, "pages", "index.tsx"),
    `import Head from "next/head";

export default function Home() {
  return (
    <>
      <Head>
        <title>Home Page</title>
        <meta name="description" content="Welcome to Pages Router" />
      </Head>
      <h1>Home</h1>
    </>
  );
}
`,
  );

  // About page
  fs.writeFileSync(
    path.join(dir, "pages", "about", "index.tsx"),
    `import Head from "next/head";

export default function About() {
  return (
    <>
      <Head>
        <title>About Us</title>
        <meta name="description" content="About our company" />
      </Head>
      <h1>About</h1>
    </>
  );
}
`,
  );

  // API route (should be excluded)
  fs.writeFileSync(
    path.join(dir, "pages", "api", "health.ts"),
    `export default function handler(req, res) { res.status(200).json({ ok: true }); }`,
  );
}

describe("NextjsAdapter", () => {
  describe("App Router project", () => {
    let tmpDir: string;
    let adapter: NextjsAdapter;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-app-"));
      setupNextjsAppRouterProject(tmpDir);
      adapter = new NextjsAdapter(tmpDir);
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("has correct framework and version", () => {
      expect(adapter.framework).toBe("nextjs");
      expect(adapter.version).toBe("^14.2.0");
    });

    it("detects App Router mode", () => {
      expect(adapter.routerMode).toBe("app");
    });

    describe("getPages", () => {
      it("finds page.tsx files in app/ directory", async () => {
        const pages = await adapter.getPages();
        const paths = pages.map((p) => p.path);
        expect(paths).toContain(path.join("app", "page.tsx"));
        expect(paths).toContain(path.join("app", "about", "page.tsx"));
      });

      it("includes layout.tsx files", async () => {
        const pages = await adapter.getPages();
        const paths = pages.map((p) => p.path);
        expect(paths).toContain(path.join("app", "layout.tsx"));
      });

      it("extracts title from export const metadata", async () => {
        const pages = await adapter.getPages();
        const home = pages.find((p) => p.path === path.join("app", "page.tsx"));
        expect(home?.title).toBe("Home");
      });

      it("extracts description from export const metadata", async () => {
        const pages = await adapter.getPages();
        const home = pages.find((p) => p.path === path.join("app", "page.tsx"));
        expect(home?.description).toBe("Welcome to our site");
      });

      it("reports missing metadata as issues", async () => {
        const pages = await adapter.getPages();
        const about = pages.find((p) => p.path === path.join("app", "about", "page.tsx"));
        expect(about?.issues).toContain("missing metadata title");
        expect(about?.issues).toContain("missing metadata description");
      });

      it("detects dynamic generateMetadata", async () => {
        fs.writeFileSync(
          path.join(tmpDir, "app", "about", "page.tsx"),
          `export async function generateMetadata({ params }) {
  return { title: params.slug };
}

export default function Page() { return <div />; }
`,
        );
        adapter = new NextjsAdapter(tmpDir);
        const pages = await adapter.getPages();
        const about = pages.find((p) => p.path === path.join("app", "about", "page.tsx"));
        expect(about?.issues).toContain("uses dynamic generateMetadata — values not extractable");
      });
    });

    describe("getBlogPosts", () => {
      beforeEach(() => {
        // Add content directory with MDX files
        fs.mkdirSync(path.join(tmpDir, "content", "blog"), { recursive: true });
        fs.writeFileSync(
          path.join(tmpDir, "content", "blog", "hello-world.mdx"),
          `---
title: "Hello World"
description: "First post"
date: "2026-01-15"
category: "SEO"
tags:
  - seo
  - local
---

# Hello World

Content here.`,
        );
      });

      it("finds MDX blog posts in content directory", async () => {
        const posts = await adapter.getBlogPosts();
        expect(posts).toHaveLength(1);
        expect(posts[0]!.title).toBe("Hello World");
      });

      it("extracts post metadata from frontmatter", async () => {
        const posts = await adapter.getBlogPosts();
        const post = posts[0]!;
        expect(post.description).toBe("First post");
        expect(post.date).toBe("2026-01-15");
        expect(post.category).toBe("SEO");
        expect(post.tags).toEqual(["seo", "local"]);
      });
    });

    describe("readPage", () => {
      it("returns page content", async () => {
        const content = await adapter.readPage(path.join("app", "page.tsx"));
        expect(content.id).toBe(path.join("app", "page.tsx"));
        expect(content.raw).toContain("export const metadata");
        expect(content.body).toContain("export default function");
      });

      it("throws for nonexistent page", async () => {
        await expect(adapter.readPage("app/missing/page.tsx")).rejects.toThrow("Page not found");
      });
    });

    describe("writePage", () => {
      it("writes content to file", async () => {
        const pagePath = path.join("app", "page.tsx");
        const newContent = 'export default function Page() { return <p>Updated</p>; }';
        await adapter.writePage(pagePath, newContent);
        const raw = fs.readFileSync(path.join(tmpDir, pagePath), "utf-8");
        expect(raw).toBe(newContent);
      });
    });

    describe("createPage", () => {
      it("creates a new App Router page with metadata export", async () => {
        const id = await adapter.createPage(
          { title: "Contact", description: "Get in touch", path: "app/contact/page.tsx" },
          "<h1>Contact</h1>",
        );
        expect(id).toBe(path.join("app", "contact", "page.tsx"));
        const raw = fs.readFileSync(path.join(tmpDir, "app", "contact", "page.tsx"), "utf-8");
        expect(raw).toContain('title: "Contact"');
        expect(raw).toContain('description: "Get in touch"');
        expect(raw).toContain("export default function Page");
        expect(raw).toContain("<h1>Contact</h1>");
      });
    });

    describe("createBlogPost", () => {
      it("creates an MDX blog post with frontmatter", async () => {
        const id = await adapter.createBlogPost(
          {
            title: "New Post",
            description: "A new post",
            path: "content/blog/new-post.mdx",
            date: "2026-03-30",
            category: "Tech",
            tags: ["ai", "seo"],
          },
          "# New Post\n\nContent here.",
        );
        expect(id).toBe(path.join("content", "blog", "new-post.mdx"));
        const raw = fs.readFileSync(path.join(tmpDir, "content", "blog", "new-post.mdx"), "utf-8");
        expect(raw).toContain('title: "New Post"');
        expect(raw).toContain('date: "2026-03-30"');
        expect(raw).toContain("# New Post");
      });
    });

    describe("framework config", () => {
      it("returns correct build and dev commands", () => {
        expect(adapter.getBuildCommand()).toBe("next build");
        expect(adapter.getDevCommand()).toBe("next dev");
      });

      it("getConfig returns Next.js config", async () => {
        const config = await adapter.getConfig();
        expect(config.framework).toBe("nextjs");
        expect(config.version).toBe("^14.2.0");
        expect(config.outputDir).toBe(".next");
        expect(config.contentDirs).toContain("app");
      });

      it("getContentDir returns app/ for App Router", () => {
        expect(adapter.getContentDir()).toBe(path.join(tmpDir, "app"));
      });
    });

    describe("setMetaTags", () => {
      it("updates existing metadata export", async () => {
        const pagePath = path.join("app", "page.tsx");
        await adapter.setMetaTags(pagePath, {
          title: "Updated Home",
          description: "Updated description",
        });
        const meta = await adapter.getMetaTags(pagePath);
        expect(meta.title).toBe("Updated Home");
        expect(meta.description).toBe("Updated description");
      });

      it("adds metadata export when none exists", async () => {
        const pagePath = path.join("app", "about", "page.tsx");
        await adapter.setMetaTags(pagePath, {
          title: "About Title",
          description: "About Description",
        });
        const { raw } = await adapter.readPage(pagePath);
        expect(raw).toContain("export const metadata");
        expect(raw).toContain('"About Title"');
      });

      it("includes openGraph when OG properties provided", async () => {
        const pagePath = path.join("app", "page.tsx");
        await adapter.setMetaTags(pagePath, {
          title: "Home",
          description: "Welcome",
          ogTitle: "OG Home",
          ogImage: "/og.png",
        });
        const { raw } = await adapter.readPage(pagePath);
        expect(raw).toContain("openGraph:");
        expect(raw).toContain('"OG Home"');
        expect(raw).toContain('"/og.png"');
      });
    });

    describe("getSchemaMarkup", () => {
      it("returns empty array when no JSON-LD present", async () => {
        const schemas = await adapter.getSchemaMarkup(path.join("app", "page.tsx"));
        expect(schemas).toEqual([]);
      });

      it("extracts JSON-LD from dangerouslySetInnerHTML with string literal", async () => {
        const pagePath = path.join("app", "page.tsx");
        fs.writeFileSync(
          path.join(tmpDir, pagePath),
          `export const metadata = { title: "Home", description: "Test" };

export default function Page() {
  return (
    <>
      <h1>Home</h1>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: '{"@type":"Organization","name":"Test Corp","url":"https://test.com"}' }} />
    </>
  );
}
`,
        );
        const schemas = await adapter.getSchemaMarkup(pagePath);
        expect(schemas).toHaveLength(1);
        expect(schemas[0]!.type).toBe("Organization");
        expect(schemas[0]!.data["name"]).toBe("Test Corp");
      });

      it("extracts JSON-LD from dangerouslySetInnerHTML with JSON.stringify", async () => {
        const pagePath = path.join("app", "page.tsx");
        fs.writeFileSync(
          path.join(tmpDir, pagePath),
          `export default function Page() {
  return (
    <>
      <h1>Home</h1>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({"@type":"WebPage","name":"Home"}) }} />
    </>
  );
}
`,
        );
        const schemas = await adapter.getSchemaMarkup(pagePath);
        expect(schemas).toHaveLength(1);
        expect(schemas[0]!.type).toBe("WebPage");
      });

      it("reports hasSchema true when JSON-LD present", async () => {
        const pagePath = path.join("app", "page.tsx");
        fs.writeFileSync(
          path.join(tmpDir, pagePath),
          `export const metadata = { title: "Home", description: "Test" };

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: '{"@type":"Organization","name":"Test"}' }} />
      <h1>Home</h1>
    </>
  );
}
`,
        );
        adapter = new NextjsAdapter(tmpDir);
        const pages = await adapter.getPages();
        const home = pages.find((p) => p.path === path.join("app", "page.tsx"));
        expect(home?.hasSchema).toBe(true);
      });
    });

    describe("setSchemaMarkup", () => {
      it("adds JSON-LD script to page", async () => {
        const pagePath = path.join("app", "page.tsx");
        await adapter.setSchemaMarkup(pagePath, [
          { type: "Organization", data: { "@type": "Organization", name: "Acme Inc", url: "https://acme.com" } },
        ]);
        const { raw } = await adapter.readPage(pagePath);
        expect(raw).toContain("application/ld+json");
        expect(raw).toContain("Acme Inc");
      });

      it("replaces existing JSON-LD scripts", async () => {
        const pagePath = path.join("app", "page.tsx");
        fs.writeFileSync(
          path.join(tmpDir, pagePath),
          `export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: '{"@type":"Organization","name":"Old"}' }} />
      <h1>Home</h1>
    </>
  );
}
`,
        );
        await adapter.setSchemaMarkup(pagePath, [
          { type: "Organization", data: { "@type": "Organization", name: "New Corp" } },
        ]);
        const { raw } = await adapter.readPage(pagePath);
        expect(raw).not.toContain('"Old"');
        expect(raw).toContain("New Corp");
      });

      it("removes all JSON-LD when empty array passed", async () => {
        const pagePath = path.join("app", "page.tsx");
        fs.writeFileSync(
          path.join(tmpDir, pagePath),
          `export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: '{"@type":"Organization","name":"Test"}' }} />
      <h1>Home</h1>
    </>
  );
}
`,
        );
        await adapter.setSchemaMarkup(pagePath, []);
        const { raw } = await adapter.readPage(pagePath);
        expect(raw).not.toContain("application/ld+json");
      });
    });
  });

  describe("Pages Router project", () => {
    let tmpDir: string;
    let adapter: NextjsAdapter;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-pages-"));
      setupNextjsPagesRouterProject(tmpDir);
      adapter = new NextjsAdapter(tmpDir);
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("has correct framework and version", () => {
      expect(adapter.framework).toBe("nextjs");
      expect(adapter.version).toBe("^13.5.0");
    });

    it("detects Pages Router mode", () => {
      expect(adapter.routerMode).toBe("pages");
    });

    describe("getPages", () => {
      it("finds page files in pages/ directory", async () => {
        const pages = await adapter.getPages();
        const paths = pages.map((p) => p.path);
        expect(paths).toContain(path.join("pages", "index.tsx"));
        expect(paths).toContain(path.join("pages", "about", "index.tsx"));
      });

      it("excludes _app, _document, _error files", async () => {
        const pages = await adapter.getPages();
        const paths = pages.map((p) => p.path);
        expect(paths).not.toContain(path.join("pages", "_app.tsx"));
      });

      it("excludes api/ routes", async () => {
        const pages = await adapter.getPages();
        const paths = pages.map((p) => p.path);
        const apiPaths = paths.filter((p) => p.includes("api"));
        expect(apiPaths).toHaveLength(0);
      });

      it("extracts title from Head component", async () => {
        const pages = await adapter.getPages();
        const home = pages.find((p) => p.path === path.join("pages", "index.tsx"));
        expect(home?.title).toBe("Home Page");
      });

      it("extracts description from Head component", async () => {
        const pages = await adapter.getPages();
        const home = pages.find((p) => p.path === path.join("pages", "index.tsx"));
        expect(home?.description).toBe("Welcome to Pages Router");
      });
    });

    describe("setMetaTags", () => {
      it("updates existing Head content", async () => {
        const pagePath = path.join("pages", "index.tsx");
        await adapter.setMetaTags(pagePath, {
          title: "Updated Home",
          description: "Updated desc",
        });
        const meta = await adapter.getMetaTags(pagePath);
        expect(meta.title).toBe("Updated Home");
        expect(meta.description).toBe("Updated desc");
      });

      it("adds OG meta tags in Head", async () => {
        const pagePath = path.join("pages", "index.tsx");
        await adapter.setMetaTags(pagePath, {
          title: "Home",
          description: "Desc",
          ogTitle: "OG Title",
          ogDescription: "OG Desc",
        });
        const { raw } = await adapter.readPage(pagePath);
        expect(raw).toContain('property="og:title"');
        expect(raw).toContain('content="OG Title"');
      });
    });
  });

  describe("parseAppRouterMetadata", () => {
    it("parses simple metadata export", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-meta-"));
      setupNextjsAppRouterProject(tmpDir);
      const adapter = new NextjsAdapter(tmpDir);
      const meta = await adapter.getMetaTags(path.join("app", "page.tsx"));
      expect(meta.title).toBe("Home");
      expect(meta.description).toBe("Welcome to our site");
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("handles metadata with TypeScript type annotation", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-meta-"));
      setupNextjsAppRouterProject(tmpDir);
      fs.writeFileSync(
        path.join(tmpDir, "app", "page.tsx"),
        `import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Typed Page",
  description: "With type annotation",
};

export default function Page() { return <div />; }
`,
      );
      const adapter = new NextjsAdapter(tmpDir);
      const meta = await adapter.getMetaTags(path.join("app", "page.tsx"));
      expect(meta.title).toBe("Typed Page");
      expect(meta.description).toBe("With type annotation");
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("parses metadata with openGraph properties", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-meta-"));
      setupNextjsAppRouterProject(tmpDir);
      fs.writeFileSync(
        path.join(tmpDir, "app", "page.tsx"),
        `export const metadata = {
  title: "OG Test",
  description: "Testing OG",
  openGraph: {
    title: "OG Title",
    description: "OG Desc",
    images: ["/og.png"],
  },
};

export default function Page() { return <div />; }
`,
      );
      const adapter = new NextjsAdapter(tmpDir);
      const meta = await adapter.getMetaTags(path.join("app", "page.tsx"));
      expect(meta.title).toBe("OG Test");
      expect(meta.ogTitle).toBe("OG Title");
      expect(meta.ogDescription).toBe("OG Desc");
      expect(meta.ogImage).toBe("/og.png");
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("returns empty strings for missing metadata", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-meta-"));
      setupNextjsAppRouterProject(tmpDir);
      const adapter = new NextjsAdapter(tmpDir);
      const meta = await adapter.getMetaTags(path.join("app", "about", "page.tsx"));
      expect(meta.title).toBe("");
      expect(meta.description).toBe("");
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });
  });
});

describe("NextjsAdapter integration", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-nextjs-int-"));
    setupNextjsAppRouterProject(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("createProjectContext returns NextjsAdapter for Next.js project", async () => {
    const ctx = await createProjectContext(tmpDir, "test-nextjs");
    expect(ctx).not.toBeNull();
    expect(ctx!.adapter.framework).toBe("nextjs");
    expect(ctx!.detection.framework).toBe("nextjs");
  });

  it("createProjectContext adapter can scan pages", async () => {
    const ctx = await createProjectContext(tmpDir, "test-nextjs");
    const pages = await ctx!.adapter.getPages();
    expect(pages.length).toBeGreaterThan(0);
  });
});
