import { describe, it, expect } from "vitest";
import type {
  ProjectAdapter,
  PageMeta,
  PostMeta,
  FrameworkConfig,
} from "../../src/project/adapter.js";
import type { Framework } from "../../src/types/project.js";

describe("ProjectAdapter interface", () => {
  it("defines a valid adapter shape", () => {
    // Type-level test: verify the interface is importable and structurally sound
    const mock: ProjectAdapter = {
      framework: "html" as Framework,
      version: "1.0.0",
      getPages: async () => [],
      getBlogPosts: async () => [],
      getContentDir: () => ".",
      readPage: async () => ({ id: "1", path: "/", raw: "", body: "" }),
      writePage: async () => {},
      createPage: async () => "new-id",
      createBlogPost: async () => "new-id",
      getMetaTags: async () => ({ title: "", description: "" }),
      setMetaTags: async () => {},
      getSchemaMarkup: async () => [],
      setSchemaMarkup: async () => {},
      getBuildCommand: () => "",
      getDevCommand: () => "",
      getConfig: async () => ({
        framework: "html" as Framework,
        version: "1.0.0",
        buildCommand: "",
        devCommand: "",
        outputDir: ".",
      }),
    };
    expect(mock.framework).toBe("html");
    expect(typeof mock.getPages).toBe("function");
    expect(typeof mock.readPage).toBe("function");
    expect(typeof mock.getMetaTags).toBe("function");
    expect(typeof mock.getSchemaMarkup).toBe("function");
    expect(typeof mock.getConfig).toBe("function");
  });

  it("PageMeta has required fields", () => {
    const meta: PageMeta = { title: "Home", description: "Welcome", path: "index.html" };
    expect(meta.title).toBe("Home");
    expect(meta.path).toBe("index.html");
  });

  it("PostMeta extends PageMeta with blog fields", () => {
    const meta: PostMeta = {
      title: "My Post",
      description: "A post",
      path: "blog/post.md",
      date: "2026-01-01",
      category: "SEO",
      tags: ["seo", "local"],
    };
    expect(meta.date).toBe("2026-01-01");
    expect(meta.tags).toContain("seo");
  });

  it("FrameworkConfig has required fields", () => {
    const config: FrameworkConfig = {
      framework: "astro",
      version: "5.7.0",
      buildCommand: "astro build",
      devCommand: "astro dev",
      outputDir: "dist",
    };
    expect(config.framework).toBe("astro");
    expect(config.outputDir).toBe("dist");
  });
});
