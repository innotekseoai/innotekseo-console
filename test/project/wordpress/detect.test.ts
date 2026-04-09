// test/project/wordpress/detect.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  detectWpCliPrefix,
  detectSEOPlugin,
  detectActiveTheme,
  detectWordPressVersion,
} from "../../../src/project/wordpress/detect.js";

vi.mock("node:child_process", () => ({
  execSync: vi.fn(),
}));

vi.mock("node:fs", () => ({
  default: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    readdirSync: vi.fn(),
  },
}));

import { execSync } from "node:child_process";
import fs from "node:fs";

const mockExecSync = vi.mocked(execSync);
const mockExistsSync = vi.mocked(fs.existsSync);
const mockReadFileSync = vi.mocked(fs.readFileSync);
const mockReaddirSync = vi.mocked(fs.readdirSync);

describe("WordPress detection utilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("detectWpCliPrefix", () => {
    it("returns 'ddev wp' when .ddev directory exists", () => {
      mockExistsSync.mockImplementation((p: unknown) => {
        if (String(p).endsWith(".ddev")) return true;
        return false;
      });

      expect(detectWpCliPrefix("/var/www/html")).toBe("ddev wp");
    });

    it("returns 'npx wp-env run cli wp' when .wp-env.json exists", () => {
      mockExistsSync.mockImplementation((p: unknown) => {
        if (String(p).endsWith(".wp-env.json")) return true;
        return false;
      });

      expect(detectWpCliPrefix("/var/www/html")).toBe("npx wp-env run cli wp");
    });

    it("returns 'wp' as default when no environment detected", () => {
      mockExistsSync.mockReturnValue(false);
      mockExecSync.mockReturnValue(Buffer.from("WP-CLI 2.10.0\n"));

      expect(detectWpCliPrefix("/var/www/html")).toBe("wp");
    });

    it("returns 'wp' when plain wp command is available", () => {
      mockExistsSync.mockReturnValue(false);
      mockExecSync.mockReturnValue(Buffer.from("WP-CLI 2.10.0\n"));

      expect(detectWpCliPrefix("/var/www/html")).toBe("wp");
    });

    it("returns null when no WP-CLI is available", () => {
      mockExistsSync.mockReturnValue(false);
      mockExecSync.mockImplementation(() => {
        throw new Error("command not found");
      });

      expect(detectWpCliPrefix("/var/www/html")).toBeNull();
    });
  });

  describe("detectSEOPlugin", () => {
    it("detects Yoast SEO from plugin directory", () => {
      mockExistsSync.mockImplementation((p: unknown) => {
        if (String(p).includes("wordpress-seo")) return true;
        return false;
      });

      expect(detectSEOPlugin("/var/www/html")).toBe("yoast");
    });

    it("detects RankMath from plugin directory", () => {
      mockExistsSync.mockImplementation((p: unknown) => {
        if (String(p).includes("seo-by-rank-math")) return true;
        return false;
      });

      expect(detectSEOPlugin("/var/www/html")).toBe("rankmath");
    });

    it("detects AIOSEO from plugin directory", () => {
      mockExistsSync.mockImplementation((p: unknown) => {
        if (String(p).includes("all-in-one-seo-pack")) return true;
        return false;
      });

      expect(detectSEOPlugin("/var/www/html")).toBe("aioseo");
    });

    it("returns 'none' when no SEO plugin detected", () => {
      mockExistsSync.mockReturnValue(false);

      expect(detectSEOPlugin("/var/www/html")).toBe("none");
    });
  });

  describe("detectActiveTheme", () => {
    it("reads active theme from wp-config.php stylesheet value", () => {
      mockExecSync.mockReturnValue("twentytwentyfour\n");

      expect(detectActiveTheme("/var/www/html", "wp")).toBe("twentytwentyfour");
      expect(mockExecSync).toHaveBeenCalledWith(
        "wp option get stylesheet",
        expect.objectContaining({ cwd: "/var/www/html" }),
      );
    });

    it("falls back to first directory in themes when WP-CLI fails", () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("not available");
      });
      mockExistsSync.mockReturnValue(true);
      mockReaddirSync.mockReturnValue([
        { name: "mytheme", isDirectory: () => true },
        { name: "twentytwentyfour", isDirectory: () => true },
      ] as unknown as ReturnType<typeof fs.readdirSync>);

      expect(detectActiveTheme("/var/www/html", "wp")).toBe("mytheme");
    });

    it("returns null when no theme can be detected", () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("not available");
      });
      mockExistsSync.mockReturnValue(false);

      expect(detectActiveTheme("/var/www/html", "wp")).toBeNull();
    });
  });

  describe("detectWordPressVersion", () => {
    it("reads version from wp-includes/version.php", () => {
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(
        "<?php\n$wp_version = '6.5.2';\n$wp_db_version = 57155;\n",
      );

      expect(detectWordPressVersion("/var/www/html")).toBe("6.5.2");
    });

    it("returns null when version.php not found", () => {
      mockExistsSync.mockReturnValue(false);

      expect(detectWordPressVersion("/var/www/html")).toBeNull();
    });

    it("returns null when version cannot be parsed", () => {
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue("<?php\n// corrupted\n");

      expect(detectWordPressVersion("/var/www/html")).toBeNull();
    });
  });
});
