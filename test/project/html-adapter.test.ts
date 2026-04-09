import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { StaticHtmlAdapter } from "../../src/project/html-adapter.js";

const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <title>Home Page</title>
  <meta name="description" content="Welcome to our site">
  <meta property="og:title" content="OG Home">
  <meta property="og:description" content="OG Welcome">
  <meta property="og:image" content="/img/og.png">
  <link rel="canonical" href="https://example.com/">
  <script type="application/ld+json">
  {
    "@type": "Organization",
    "name": "Example Inc"
  }
  </script>
</head>
<body>
  <h1>Hello World</h1>
</body>
</html>`;

const MINIMAL_HTML = `<!DOCTYPE html>
<html>
<head><title>About</title></head>
<body><p>About us</p></body>
</html>`;

const NO_TITLE_HTML = `<!DOCTYPE html>
<html>
<head></head>
<body><p>No title</p></body>
</html>`;

describe("StaticHtmlAdapter", () => {
  let tmpDir: string;
  let adapter: StaticHtmlAdapter;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-html-"));
    fs.writeFileSync(path.join(tmpDir, "index.html"), SAMPLE_HTML);
    fs.writeFileSync(path.join(tmpDir, "about.html"), MINIMAL_HTML);
    fs.mkdirSync(path.join(tmpDir, "blog"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "blog", "post1.html"), MINIMAL_HTML);
    adapter = new StaticHtmlAdapter(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("has correct framework and version", () => {
    expect(adapter.framework).toBe("html");
    expect(adapter.version).toBe("static");
  });

  it("getContentDir returns root directory", () => {
    expect(adapter.getContentDir()).toBe(tmpDir);
  });

  describe("getPages", () => {
    it("finds all HTML files recursively", async () => {
      const pages = await adapter.getPages();
      expect(pages).toHaveLength(3);
      const paths = pages.map((p) => p.path);
      expect(paths).toContain("index.html");
      expect(paths).toContain("about.html");
      expect(paths).toContain(path.join("blog", "post1.html"));
    });

    it("extracts title from <title> tag", async () => {
      const pages = await adapter.getPages();
      const index = pages.find((p) => p.path === "index.html");
      expect(index?.title).toBe("Home Page");
    });

    it("extracts description from meta tag", async () => {
      const pages = await adapter.getPages();
      const index = pages.find((p) => p.path === "index.html");
      expect(index?.description).toBe("Welcome to our site");
    });

    it("detects JSON-LD schema presence", async () => {
      const pages = await adapter.getPages();
      const index = pages.find((p) => p.path === "index.html");
      expect(index?.hasSchema).toBe(true);
      const about = pages.find((p) => p.path === "about.html");
      expect(about?.hasSchema).toBe(false);
    });

    it("reports missing title as issue", async () => {
      fs.writeFileSync(path.join(tmpDir, "notitle.html"), NO_TITLE_HTML);
      adapter = new StaticHtmlAdapter(tmpDir);
      const pages = await adapter.getPages();
      const noTitle = pages.find((p) => p.path === "notitle.html");
      expect(noTitle?.title).toBe("(untitled)");
      expect(noTitle?.issues).toContain("missing title");
    });

    it("reports missing description as issue", async () => {
      const pages = await adapter.getPages();
      const about = pages.find((p) => p.path === "about.html");
      expect(about?.issues).toContain("missing meta description");
    });

    it("reports missing schema as issue", async () => {
      const pages = await adapter.getPages();
      const about = pages.find((p) => p.path === "about.html");
      expect(about?.issues).toContain("missing schema markup");
    });
  });

  describe("readPage", () => {
    it("returns full page content", async () => {
      const content = await adapter.readPage("index.html");
      expect(content.id).toBe("index.html");
      expect(content.path).toBe("index.html");
      expect(content.raw).toBe(SAMPLE_HTML);
      expect(content.body).toBe(SAMPLE_HTML);
      expect(content.frontmatter).toBeUndefined();
    });

    it("throws for nonexistent page", async () => {
      await expect(adapter.readPage("missing.html")).rejects.toThrow();
    });
  });

  describe("writePage", () => {
    it("writes content to file", async () => {
      const newContent = "<html><head><title>Updated</title></head><body></body></html>";
      await adapter.writePage("index.html", newContent);
      const raw = fs.readFileSync(path.join(tmpDir, "index.html"), "utf-8");
      expect(raw).toBe(newContent);
    });
  });

  describe("createPage", () => {
    it("creates a new HTML file", async () => {
      const id = await adapter.createPage(
        { title: "Contact", description: "Get in touch", path: "contact.html" },
        "<h1>Contact Us</h1>",
      );
      expect(id).toBe("contact.html");
      const content = fs.readFileSync(path.join(tmpDir, "contact.html"), "utf-8");
      expect(content).toContain("<title>Contact</title>");
      expect(content).toContain('<meta name="description" content="Get in touch">');
      expect(content).toContain("<h1>Contact Us</h1>");
    });

    it("creates subdirectories as needed", async () => {
      const id = await adapter.createPage(
        { title: "New", description: "desc", path: "sub/dir/new.html" },
        "<p>content</p>",
      );
      expect(id).toBe(path.join("sub", "dir", "new.html"));
      expect(fs.existsSync(path.join(tmpDir, "sub", "dir", "new.html"))).toBe(true);
    });
  });

  describe("getMetaTags", () => {
    it("extracts all meta tags from HTML", async () => {
      const meta = await adapter.getMetaTags("index.html");
      expect(meta.title).toBe("Home Page");
      expect(meta.description).toBe("Welcome to our site");
      expect(meta.ogTitle).toBe("OG Home");
      expect(meta.ogDescription).toBe("OG Welcome");
      expect(meta.ogImage).toBe("/img/og.png");
      expect(meta.canonical).toBe("https://example.com/");
    });
  });

  describe("setMetaTags", () => {
    it("updates title and meta description in HTML", async () => {
      await adapter.setMetaTags("about.html", {
        title: "New About",
        description: "Updated description",
      });
      const raw = fs.readFileSync(path.join(tmpDir, "about.html"), "utf-8");
      expect(raw).toContain("<title>New About</title>");
      expect(raw).toContain('content="Updated description"');
    });
  });

  describe("getSchemaMarkup", () => {
    it("extracts JSON-LD schemas", async () => {
      const schemas = await adapter.getSchemaMarkup("index.html");
      expect(schemas).toHaveLength(1);
      expect(schemas[0]!.type).toBe("Organization");
      expect(schemas[0]!.data["name"]).toBe("Example Inc");
    });

    it("returns empty array when no schemas", async () => {
      const schemas = await adapter.getSchemaMarkup("about.html");
      expect(schemas).toHaveLength(0);
    });
  });

  describe("setSchemaMarkup", () => {
    it("injects JSON-LD script tag into head", async () => {
      await adapter.setSchemaMarkup("about.html", [
        { type: "LocalBusiness", data: { name: "Test Biz" } },
      ]);
      const raw = fs.readFileSync(path.join(tmpDir, "about.html"), "utf-8");
      expect(raw).toContain('type="application/ld+json"');
      expect(raw).toContain('"@type":"LocalBusiness"');
      expect(raw).toContain('"name":"Test Biz"');
    });
  });

  describe("getBlogPosts", () => {
    it("returns empty array for static HTML (no blog convention)", async () => {
      const posts = await adapter.getBlogPosts();
      expect(posts).toEqual([]);
    });
  });

  describe("framework config", () => {
    it("returns static build/dev commands", () => {
      expect(adapter.getBuildCommand()).toBe("");
      expect(adapter.getDevCommand()).toBe("npx serve .");
    });

    it("getConfig returns full config object", async () => {
      const config = await adapter.getConfig();
      expect(config.framework).toBe("html");
      expect(config.version).toBe("static");
      expect(config.outputDir).toBe(".");
    });
  });
});
