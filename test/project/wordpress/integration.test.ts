// test/project/wordpress/integration.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createWordPressAdapter } from "../../../src/project/wordpress/index.js";

vi.mock("node:child_process", () => ({
  execSync: vi.fn(),
}));

vi.mock("node:fs", () => ({
  default: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    readdirSync: vi.fn(),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn(),
  },
}));

import { execSync } from "node:child_process";
import fs from "node:fs";

const mockExecSync = vi.mocked(execSync);
const mockExistsSync = vi.mocked(fs.existsSync);
const mockReadFileSync = vi.mocked(fs.readFileSync);
const mockReaddirSync = vi.mocked(fs.readdirSync);

describe("createWordPressAdapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates local adapter with auto-detected WP-CLI, theme, and SEO plugin", () => {
    // Setup: local WordPress with DDEV and Yoast
    mockExistsSync.mockImplementation((p: unknown) => {
      const s = String(p);
      if (s.endsWith(".ddev")) return true;
      if (s.includes("wordpress-seo")) return true;
      if (s.endsWith("version.php")) return true;
      if (s.includes("wp-content/themes")) return true;
      return false;
    });
    mockReadFileSync.mockReturnValue("<?php\n$wp_version = '6.5.2';\n");
    mockExecSync.mockReturnValue(Buffer.from("mytheme\n"));
    mockReaddirSync.mockReturnValue([]);

    const adapter = createWordPressAdapter("/var/www/html", {
      mode: "local",
    });

    expect(adapter.framework).toBe("wordpress");
    expect(adapter.version).toBe("6.5.2");
  });

  it("creates remote-api adapter with provided credentials", () => {
    mockExistsSync.mockReturnValue(false);
    mockReadFileSync.mockReturnValue("");

    const adapter = createWordPressAdapter("https://example.com", {
      mode: "remote-api",
      username: "admin",
      applicationPassword: "xxxx xxxx xxxx xxxx xxxx xxxx",
      themeName: "twentytwentyfour",
      seoPlugin: "yoast",
    });

    expect(adapter.framework).toBe("wordpress");
  });

  it("creates remote-api-sftp adapter with SFTP config", () => {
    mockExistsSync.mockReturnValue(false);
    mockReadFileSync.mockReturnValue("");

    const adapter = createWordPressAdapter("https://example.com", {
      mode: "remote-api-sftp",
      username: "admin",
      applicationPassword: "xxxx xxxx xxxx xxxx xxxx xxxx",
      themeName: "twentytwentyfour",
      seoPlugin: "yoast",
      sftp: {
        host: "example.com",
        port: 22,
        username: "sftpuser",
        password: "sftppass",
        remotePath: "/var/www/html/wp-content/themes/twentytwentyfour",
      },
    });

    expect(adapter.framework).toBe("wordpress");
  });

  it("defaults to version 'unknown' when detection fails", () => {
    mockExistsSync.mockImplementation((p: unknown) => {
      if (String(p).endsWith(".ddev")) return true;
      return false;
    });
    mockExecSync.mockImplementation((cmd: unknown) => {
      if (String(cmd).includes("option get stylesheet")) {
        return Buffer.from("mytheme\n");
      }
      throw new Error("not found");
    });
    mockReadFileSync.mockReturnValue("");
    mockReaddirSync.mockReturnValue([]);

    const adapter = createWordPressAdapter("/var/www/html", {
      mode: "local",
    });

    expect(adapter.version).toBe("unknown");
  });
});
