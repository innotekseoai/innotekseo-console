// test/project/wordpress/remote-content-client.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { RemoteContentClient } from "../../../src/project/wordpress/remote-content-client.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers({ "content-type": "application/json" }),
  } as Response;
}

describe("RemoteContentClient", () => {
  let client: RemoteContentClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new RemoteContentClient(
      "https://example.com",
      "admin",
      "xxxx xxxx xxxx xxxx xxxx xxxx",
    );
  });

  describe("auth header", () => {
    it("sends Basic auth with base64-encoded credentials", async () => {
      mockFetch.mockResolvedValue(jsonResponse([]));

      await client.listPosts("post");

      const expectedAuth =
        "Basic " +
        Buffer.from("admin:xxxx xxxx xxxx xxxx xxxx xxxx").toString("base64");
      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: expectedAuth,
          }),
        }),
      );
    });
  });

  describe("listPosts", () => {
    it("fetches posts from REST API", async () => {
      mockFetch.mockResolvedValue(
        jsonResponse([
          {
            id: 1,
            title: { rendered: "Hello World" },
            slug: "hello-world",
            status: "publish",
            type: "post",
            date: "2026-01-01T00:00:00",
            content: { rendered: "<p>Hello</p>" },
          },
        ]),
      );

      const posts = await client.listPosts("post");

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/wp-json/wp/v2/posts?per_page=100&page=1",
        expect.anything(),
      );
      expect(posts).toHaveLength(1);
      expect(posts[0]!.id).toBe(1);
      expect(posts[0]!.title.rendered).toBe("Hello World");
    });

    it("fetches pages when postType is page", async () => {
      mockFetch.mockResolvedValue(jsonResponse([]));

      await client.listPosts("page");

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/wp-json/wp/v2/pages?per_page=100&page=1",
        expect.anything(),
      );
    });
  });

  describe("getPost", () => {
    it("fetches single post by ID", async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({
          id: 42,
          title: { rendered: "Test Post" },
          content: { rendered: "<p>Content</p>" },
          slug: "test-post",
          status: "publish",
        }),
      );

      const post = await client.getPost(42, "post");

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/wp-json/wp/v2/posts/42",
        expect.anything(),
      );
      expect(post.title.rendered).toBe("Test Post");
    });

    it("throws on 404", async () => {
      mockFetch.mockResolvedValue(jsonResponse({ code: "rest_post_invalid_id" }, 404));

      await expect(client.getPost(999, "post")).rejects.toThrow("Failed to fetch post 999");
    });
  });

  describe("createPost", () => {
    it("creates post with draft status via POST", async () => {
      mockFetch.mockResolvedValue(jsonResponse({ id: 55 }, 201));

      const id = await client.createPost({
        title: "New Post",
        content: "<p>Body</p>",
        type: "post",
        status: "draft",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/wp-json/wp/v2/posts",
        expect.objectContaining({
          method: "POST",
          body: expect.any(String),
        }),
      );
      const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
      expect(body.status).toBe("draft");
      expect(id).toBe(55);
    });

    it("forces draft status even if publish is requested", async () => {
      mockFetch.mockResolvedValue(jsonResponse({ id: 56 }, 201));

      await client.createPost({
        title: "Sneaky",
        content: "<p>Body</p>",
        type: "post",
        status: "publish",
      });

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
      expect(body.status).toBe("draft");
    });
  });

  describe("updatePost", () => {
    it("updates post via PUT", async () => {
      mockFetch.mockResolvedValue(jsonResponse({ id: 1 }));

      await client.updatePost(1, "post", {
        title: "Updated",
        content: "<p>New content</p>",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/wp-json/wp/v2/posts/1",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("getMeta", () => {
    it("fetches post meta via REST API", async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({
          id: 1,
          meta: { _yoast_wpseo_title: "SEO Title" },
        }),
      );

      const meta = await client.getMeta(1, "post");

      expect(meta._yoast_wpseo_title).toBe("SEO Title");
    });
  });

  describe("updateMeta", () => {
    it("updates post meta via PUT", async () => {
      mockFetch.mockResolvedValue(jsonResponse({ id: 1 }));

      await client.updateMeta(1, "post", {
        _yoast_wpseo_title: "New SEO Title",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/wp-json/wp/v2/posts/1",
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining("_yoast_wpseo_title"),
        }),
      );
    });
  });
});
