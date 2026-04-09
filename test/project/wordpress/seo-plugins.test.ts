// test/project/wordpress/seo-plugins.test.ts
import { describe, it, expect } from "vitest";
import {
  YoastPlugin,
  RankMathPlugin,
  AIOSEOPlugin,
  NoSEOPlugin,
  type SEOPlugin,
} from "../../../src/project/wordpress/seo-plugins/index.js";

describe("SEOPlugin implementations", () => {
  describe("YoastPlugin", () => {
    const plugin: SEOPlugin = new YoastPlugin();

    it("returns correct plugin name", () => {
      expect(plugin.name).toBe("yoast");
    });

    it("returns correct title meta key", () => {
      expect(plugin.titleKey).toBe("_yoast_wpseo_title");
    });

    it("returns correct description meta key", () => {
      expect(plugin.descriptionKey).toBe("_yoast_wpseo_metadesc");
    });

    it("formats meta args for WP-CLI", () => {
      expect(plugin.getMetaReadArgs(42)).toEqual([
        { key: "_yoast_wpseo_title", postId: 42 },
        { key: "_yoast_wpseo_metadesc", postId: 42 },
      ]);
    });

    it("formats meta write args for WP-CLI", () => {
      const args = plugin.getMetaWriteArgs(42, {
        title: "My Title",
        description: "My desc",
      });
      expect(args).toEqual([
        { key: "_yoast_wpseo_title", value: "My Title", postId: 42 },
        { key: "_yoast_wpseo_metadesc", value: "My desc", postId: 42 },
      ]);
    });

    it("formats REST API meta fields", () => {
      expect(
        plugin.getRestMetaFields({ title: "T", description: "D" }),
      ).toEqual({
        _yoast_wpseo_title: "T",
        _yoast_wpseo_metadesc: "D",
      });
    });

    it("parses REST API meta response", () => {
      const result = plugin.parseRestMeta({
        _yoast_wpseo_title: "Title",
        _yoast_wpseo_metadesc: "Desc",
      });
      expect(result).toEqual({ title: "Title", description: "Desc" });
    });
  });

  describe("RankMathPlugin", () => {
    const plugin: SEOPlugin = new RankMathPlugin();

    it("returns correct plugin name", () => {
      expect(plugin.name).toBe("rankmath");
    });

    it("returns correct meta keys", () => {
      expect(plugin.titleKey).toBe("rank_math_title");
      expect(plugin.descriptionKey).toBe("rank_math_description");
    });

    it("formats REST API meta fields", () => {
      expect(
        plugin.getRestMetaFields({ title: "T", description: "D" }),
      ).toEqual({
        rank_math_title: "T",
        rank_math_description: "D",
      });
    });

    it("parses REST API meta response", () => {
      const result = plugin.parseRestMeta({
        rank_math_title: "Title",
        rank_math_description: "Desc",
      });
      expect(result).toEqual({ title: "Title", description: "Desc" });
    });
  });

  describe("AIOSEOPlugin", () => {
    const plugin: SEOPlugin = new AIOSEOPlugin();

    it("returns correct plugin name", () => {
      expect(plugin.name).toBe("aioseo");
    });

    it("returns correct meta keys", () => {
      expect(plugin.titleKey).toBe("_aioseo_title");
      expect(plugin.descriptionKey).toBe("_aioseo_description");
    });

    it("formats REST API meta fields", () => {
      expect(
        plugin.getRestMetaFields({ title: "T", description: "D" }),
      ).toEqual({
        _aioseo_title: "T",
        _aioseo_description: "D",
      });
    });

    it("parses REST API meta response", () => {
      const result = plugin.parseRestMeta({
        _aioseo_title: "Title",
        _aioseo_description: "Desc",
      });
      expect(result).toEqual({ title: "Title", description: "Desc" });
    });
  });

  describe("NoSEOPlugin", () => {
    const plugin: SEOPlugin = new NoSEOPlugin();

    it("returns correct plugin name", () => {
      expect(plugin.name).toBe("none");
    });

    it("returns empty string meta keys", () => {
      expect(plugin.titleKey).toBe("");
      expect(plugin.descriptionKey).toBe("");
    });

    it("returns empty REST meta fields", () => {
      expect(
        plugin.getRestMetaFields({ title: "T", description: "D" }),
      ).toEqual({});
    });

    it("returns empty strings from parseRestMeta", () => {
      const result = plugin.parseRestMeta({});
      expect(result).toEqual({ title: "", description: "" });
    });

    it("generates wp_head hook snippet for schema injection", () => {
      const snippet = plugin.getSchemaInjectionSnippet([
        { type: "LocalBusiness", data: { name: "Test" } },
      ]);
      expect(snippet).toContain("add_action('wp_head'");
      expect(snippet).toContain("application/ld+json");
      expect(snippet).toContain("LocalBusiness");
    });
  });
});
