// test/project/wordpress/local-content-client.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { LocalContentClient } from "../../../src/project/wordpress/local-content-client.js";

vi.mock("node:child_process", () => ({
  execSync: vi.fn(),
}));

import { execSync } from "node:child_process";
const mockExecSync = vi.mocked(execSync);

describe("LocalContentClient", () => {
  let client: LocalContentClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new LocalContentClient("/var/www/html", "wp");
  });

  describe("constructor", () => {
    it("stores directory and wpCliPrefix", () => {
      expect(client.directory).toBe("/var/www/html");
      expect(client.wpCliPrefix).toBe("wp");
    });

    it("accepts custom wpCliPrefix for DDEV", () => {
      const ddevClient = new LocalContentClient("/var/www/html", "ddev wp");
      expect(ddevClient.wpCliPrefix).toBe("ddev wp");
    });
  });

  describe("listPosts", () => {
    it("calls wp post list with JSON format", async () => {
      mockExecSync.mockReturnValue(
        JSON.stringify([
          { ID: 1, post_title: "Hello World", post_name: "hello-world", post_type: "post", post_status: "publish" },
          { ID: 2, post_title: "Sample Page", post_name: "sample-page", post_type: "page", post_status: "publish" },
        ]),
      );

      const posts = await client.listPosts("post");

      expect(mockExecSync).toHaveBeenCalledWith(
        "wp post list --post_type=post --format=json --fields=ID,post_title,post_name,post_type,post_status,post_date",
        { cwd: "/var/www/html", encoding: "utf-8", timeout: 30000 },
      );
      expect(posts).toHaveLength(2);
      expect(posts[0]).toEqual({
        ID: 1,
        post_title: "Hello World",
        post_name: "hello-world",
        post_type: "post",
        post_status: "publish",
      });
    });

    it("uses custom wpCliPrefix", async () => {
      const ddevClient = new LocalContentClient("/var/www/html", "ddev wp");
      mockExecSync.mockReturnValue("[]");

      await ddevClient.listPosts("page");

      expect(mockExecSync).toHaveBeenCalledWith(
        "ddev wp post list --post_type=page --format=json --fields=ID,post_title,post_name,post_type,post_status,post_date",
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
    });
  });

  describe("getPost", () => {
    it("calls wp post get with JSON format", async () => {
      mockExecSync.mockReturnValue(
        JSON.stringify({
          ID: 1,
          post_title: "Hello World",
          post_content: "<p>Content here</p>",
          post_name: "hello-world",
          post_status: "publish",
        }),
      );

      const post = await client.getPost(1);

      expect(mockExecSync).toHaveBeenCalledWith(
        "wp post get 1 --format=json",
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
      expect(post.post_title).toBe("Hello World");
      expect(post.post_content).toBe("<p>Content here</p>");
    });
  });

  describe("createPost", () => {
    it("creates post with draft status", async () => {
      mockExecSync.mockReturnValue("42\n");

      const id = await client.createPost({
        post_title: "New Post",
        post_content: "<p>Body</p>",
        post_type: "post",
        post_status: "draft",
      });

      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("wp post create"),
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("--post_status=draft"),
        expect.anything(),
      );
      expect(id).toBe(42);
    });

    it("forces draft status even if publish is requested", async () => {
      mockExecSync.mockReturnValue("43\n");

      await client.createPost({
        post_title: "Sneaky Publish",
        post_content: "<p>Body</p>",
        post_type: "post",
        post_status: "publish",
      });

      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("--post_status=draft"),
        expect.anything(),
      );
    });
  });

  describe("updatePost", () => {
    it("calls wp post update", async () => {
      mockExecSync.mockReturnValue("Success\n");

      await client.updatePost(1, {
        post_title: "Updated Title",
        post_content: "<p>Updated</p>",
      });

      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("wp post update 1"),
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
    });
  });

  describe("getMeta", () => {
    it("calls wp post meta get", async () => {
      mockExecSync.mockReturnValue("My SEO Title\n");

      const value = await client.getMeta(1, "_yoast_wpseo_title");

      expect(mockExecSync).toHaveBeenCalledWith(
        "wp post meta get 1 _yoast_wpseo_title",
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
      expect(value).toBe("My SEO Title");
    });
  });

  describe("setMeta", () => {
    it("calls wp post meta update", async () => {
      mockExecSync.mockReturnValue("Success\n");

      await client.setMeta(1, "_yoast_wpseo_title", "New Title");

      expect(mockExecSync).toHaveBeenCalledWith(
        "wp post meta update 1 _yoast_wpseo_title 'New Title'",
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
    });

    it("escapes single quotes in values", async () => {
      mockExecSync.mockReturnValue("Success\n");

      await client.setMeta(1, "_yoast_wpseo_title", "It's a title");

      expect(mockExecSync).toHaveBeenCalledWith(
        "wp post meta update 1 _yoast_wpseo_title 'It'\\''s a title'",
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
    });
  });
});
