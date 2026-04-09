// test/project/wordpress/adapter.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { WordPressAdapter } from "../../../src/project/wordpress/adapter.js";
import type { LocalContentClient } from "../../../src/project/wordpress/local-content-client.js";
import type { RemoteContentClient } from "../../../src/project/wordpress/remote-content-client.js";
import type { FileClient } from "../../../src/project/wordpress/local-file-client.js";
import type { SEOPlugin } from "../../../src/project/wordpress/seo-plugins/index.js";
import { YoastPlugin } from "../../../src/project/wordpress/seo-plugins/index.js";

function createMockLocalContent(): LocalContentClient {
  return {
    directory: "/var/www/html",
    wpCliPrefix: "wp",
    listPosts: vi.fn(),
    getPost: vi.fn(),
    createPost: vi.fn(),
    updatePost: vi.fn(),
    getMeta: vi.fn(),
    setMeta: vi.fn(),
  } as unknown as LocalContentClient;
}

function createMockRemoteContent(): RemoteContentClient {
  return {
    siteUrl: "https://example.com",
    listPosts: vi.fn(),
    getPost: vi.fn(),
    createPost: vi.fn(),
    updatePost: vi.fn(),
    getMeta: vi.fn(),
    updateMeta: vi.fn(),
  } as unknown as RemoteContentClient;
}

function createMockFileClient(): FileClient {
  return {
    readFile: vi.fn(),
    writeFile: vi.fn(),
    listFiles: vi.fn(),
    fileExists: vi.fn(),
  };
}

describe("WordPressAdapter", () => {
  describe("local mode", () => {
    let adapter: WordPressAdapter;
    let mockContent: ReturnType<typeof createMockLocalContent>;
    let mockFiles: FileClient;
    let seoPlugin: SEOPlugin;

    beforeEach(() => {
      mockContent = createMockLocalContent();
      mockFiles = createMockFileClient();
      seoPlugin = new YoastPlugin();
      adapter = new WordPressAdapter({
        mode: "local",
        directory: "/var/www/html",
        version: "6.5.0",
        themeName: "mytheme",
        localContent: mockContent,
        fileClient: mockFiles,
        seoPlugin,
      });
    });

    it("returns correct framework and version", () => {
      expect(adapter.framework).toBe("wordpress");
      expect(adapter.version).toBe("6.5.0");
    });

    it("getPages lists pages via WP-CLI", async () => {
      vi.mocked(mockContent.listPosts).mockResolvedValue([
        {
          ID: 1,
          post_title: "Home",
          post_name: "home",
          post_type: "page",
          post_status: "publish",
        },
        {
          ID: 2,
          post_title: "About",
          post_name: "about",
          post_type: "page",
          post_status: "publish",
        },
      ]);

      const pages = await adapter.getPages();

      expect(mockContent.listPosts).toHaveBeenCalledWith("page");
      expect(pages).toHaveLength(2);
      expect(pages[0]).toEqual(
        expect.objectContaining({
          id: "1",
          path: "/home",
          title: "Home",
        }),
      );
    });

    it("getBlogPosts lists posts via WP-CLI", async () => {
      vi.mocked(mockContent.listPosts).mockResolvedValue([
        {
          ID: 10,
          post_title: "First Post",
          post_name: "first-post",
          post_type: "post",
          post_status: "publish",
          post_date: "2026-01-01",
        },
      ]);

      const posts = await adapter.getBlogPosts();

      expect(mockContent.listPosts).toHaveBeenCalledWith("post");
      expect(posts).toHaveLength(1);
      expect(posts[0]).toEqual(
        expect.objectContaining({
          id: "10",
          path: "/first-post",
          title: "First Post",
          date: "2026-01-01",
        }),
      );
    });

    it("readPage fetches post content via WP-CLI", async () => {
      vi.mocked(mockContent.getPost).mockResolvedValue({
        ID: 1,
        post_title: "Home",
        post_name: "home",
        post_content: "<p>Welcome</p>",
        post_type: "page",
        post_status: "publish",
      });

      const page = await adapter.readPage("1");

      expect(mockContent.getPost).toHaveBeenCalledWith(1);
      expect(page.body).toBe("<p>Welcome</p>");
    });

    it("createPage creates draft page via WP-CLI", async () => {
      vi.mocked(mockContent.createPost).mockResolvedValue(99);

      const id = await adapter.createPage(
        { title: "New Page", description: "A new page", path: "/new-page" },
        "<p>Content</p>",
      );

      expect(mockContent.createPost).toHaveBeenCalledWith({
        post_title: "New Page",
        post_content: "<p>Content</p>",
        post_type: "page",
        post_status: "draft",
      });
      expect(id).toBe("99");
    });

    it("getMetaTags reads SEO meta via WP-CLI", async () => {
      vi.mocked(mockContent.getMeta)
        .mockResolvedValueOnce("SEO Title")
        .mockResolvedValueOnce("SEO Description");

      const meta = await adapter.getMetaTags("1");

      expect(mockContent.getMeta).toHaveBeenCalledWith(1, "_yoast_wpseo_title");
      expect(mockContent.getMeta).toHaveBeenCalledWith(1, "_yoast_wpseo_metadesc");
      expect(meta.title).toBe("SEO Title");
      expect(meta.description).toBe("SEO Description");
    });

    it("setMetaTags writes SEO meta via WP-CLI", async () => {
      vi.mocked(mockContent.setMeta).mockResolvedValue(undefined);

      await adapter.setMetaTags("1", {
        title: "New Title",
        description: "New Desc",
      });

      expect(mockContent.setMeta).toHaveBeenCalledWith(
        1,
        "_yoast_wpseo_title",
        "New Title",
      );
      expect(mockContent.setMeta).toHaveBeenCalledWith(
        1,
        "_yoast_wpseo_metadesc",
        "New Desc",
      );
    });

    it("getContentDir returns wp-content path", () => {
      expect(adapter.getContentDir()).toBe("/var/www/html/wp-content");
    });

    it("returns expected config", async () => {
      const config = await adapter.getConfig();
      expect(config.framework).toBe("wordpress");
      expect(config.version).toBe("6.5.0");
    });
  });

  describe("remote-api mode", () => {
    let adapter: WordPressAdapter;
    let mockContent: ReturnType<typeof createMockRemoteContent>;
    let seoPlugin: SEOPlugin;

    beforeEach(() => {
      mockContent = createMockRemoteContent();
      seoPlugin = new YoastPlugin();
      adapter = new WordPressAdapter({
        mode: "remote-api",
        directory: "https://example.com",
        version: "6.4.0",
        themeName: "twentytwentyfour",
        remoteContent: mockContent,
        fileClient: null,
        seoPlugin,
      });
    });

    it("getPages lists pages via REST API", async () => {
      vi.mocked(mockContent.listPosts).mockResolvedValue([
        {
          id: 1,
          title: { rendered: "Home" },
          slug: "home",
          status: "publish",
          type: "page",
          content: { rendered: "<p>Welcome</p>" },
        },
      ]);

      const pages = await adapter.getPages();

      expect(mockContent.listPosts).toHaveBeenCalledWith("page");
      expect(pages).toHaveLength(1);
      expect(pages[0]!.title).toBe("Home");
    });

    it("readPage fetches post via REST API", async () => {
      vi.mocked(mockContent.getPost).mockResolvedValue({
        id: 1,
        title: { rendered: "Home" },
        content: { rendered: "<p>Welcome</p>" },
        slug: "home",
        status: "publish",
        type: "page",
      });

      const page = await adapter.readPage("1");

      expect(mockContent.getPost).toHaveBeenCalledWith(1, "page");
      expect(page.body).toBe("<p>Welcome</p>");
    });

    it("getMetaTags reads meta via REST API", async () => {
      vi.mocked(mockContent.getMeta).mockResolvedValue({
        _yoast_wpseo_title: "SEO Title",
        _yoast_wpseo_metadesc: "SEO Desc",
      });

      const meta = await adapter.getMetaTags("1");

      expect(meta.title).toBe("SEO Title");
      expect(meta.description).toBe("SEO Desc");
    });

    it("setMetaTags writes meta via REST API", async () => {
      vi.mocked(mockContent.updateMeta).mockResolvedValue(undefined);

      await adapter.setMetaTags("1", {
        title: "New",
        description: "Desc",
      });

      expect(mockContent.updateMeta).toHaveBeenCalledWith(1, "page", {
        _yoast_wpseo_title: "New",
        _yoast_wpseo_metadesc: "Desc",
      });
    });

    it("throws when accessing theme files without file client", async () => {
      await expect(
        adapter.getSchemaMarkup("1"),
      ).rejects.toThrow("File client not available");
    });
  });
});
