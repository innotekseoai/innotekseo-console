// test/project/wordpress/remote-file-client.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { RemoteFileClient } from "../../../src/project/wordpress/remote-file-client.js";

// Mock ssh2-sftp-client
const mockSftp = {
  connect: vi.fn().mockResolvedValue(undefined),
  end: vi.fn().mockResolvedValue(undefined),
  get: vi.fn(),
  put: vi.fn().mockResolvedValue(undefined),
  list: vi.fn(),
  exists: vi.fn(),
  rename: vi.fn().mockResolvedValue(undefined),
};

vi.mock("ssh2-sftp-client", () => ({
  default: vi.fn(() => mockSftp),
}));

describe("RemoteFileClient", () => {
  let client: RemoteFileClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new RemoteFileClient({
      host: "example.com",
      port: 22,
      username: "user",
      password: "pass",
      remotePath: "/var/www/html/wp-content/themes/mytheme",
    });
  });

  describe("readFile", () => {
    it("connects, reads file, and disconnects", async () => {
      mockSftp.get.mockResolvedValue(Buffer.from("<?php\n// functions\n"));

      const content = await client.readFile("functions.php");

      expect(mockSftp.connect).toHaveBeenCalledWith({
        host: "example.com",
        port: 22,
        username: "user",
        password: "pass",
      });
      expect(mockSftp.get).toHaveBeenCalledWith(
        "/var/www/html/wp-content/themes/mytheme/functions.php",
      );
      expect(content).toBe("<?php\n// functions\n");
      expect(mockSftp.end).toHaveBeenCalled();
    });

    it("rejects path traversal", async () => {
      await expect(client.readFile("../../wp-config.php")).rejects.toThrow(
        "Path traversal",
      );
    });
  });

  describe("writeFile", () => {
    it("creates .bak backup before writing", async () => {
      mockSftp.exists.mockResolvedValue("-");
      mockSftp.get.mockResolvedValue(Buffer.from("original content"));

      await client.writeFile("header.php", "<html>updated</html>");

      // First: read existing for backup
      expect(mockSftp.get).toHaveBeenCalledWith(
        "/var/www/html/wp-content/themes/mytheme/header.php",
      );
      // Then: write backup
      expect(mockSftp.put).toHaveBeenCalledWith(
        expect.any(Buffer),
        "/var/www/html/wp-content/themes/mytheme/header.php.bak",
      );
      // Then: write new content
      expect(mockSftp.put).toHaveBeenCalledWith(
        expect.any(Buffer),
        "/var/www/html/wp-content/themes/mytheme/header.php",
      );
      expect(mockSftp.end).toHaveBeenCalled();
    });

    it("skips backup for new files", async () => {
      mockSftp.exists.mockResolvedValue(false);

      await client.writeFile("new-file.php", "<?php\n");

      expect(mockSftp.get).not.toHaveBeenCalled();
      expect(mockSftp.put).toHaveBeenCalledTimes(1); // only the write
    });
  });

  describe("listFiles", () => {
    it("lists files recursively", async () => {
      mockSftp.list.mockImplementation(async (dir: string) => {
        if (dir === "/var/www/html/wp-content/themes/mytheme") {
          return [
            { name: "functions.php", type: "-" },
            { name: "header.php", type: "-" },
            { name: "template-parts", type: "d" },
          ];
        }
        if (dir === "/var/www/html/wp-content/themes/mytheme/template-parts") {
          return [{ name: "hero.php", type: "-" }];
        }
        return [];
      });

      const files = await client.listFiles();

      expect(files).toContain("functions.php");
      expect(files).toContain("header.php");
      expect(files).toContain("template-parts/hero.php");
      expect(mockSftp.end).toHaveBeenCalled();
    });
  });

  describe("fileExists", () => {
    it("returns true when file exists", async () => {
      mockSftp.exists.mockResolvedValue("-");
      expect(await client.fileExists("functions.php")).toBe(true);
    });

    it("returns false when file does not exist", async () => {
      mockSftp.exists.mockResolvedValue(false);
      expect(await client.fileExists("nope.php")).toBe(false);
    });
  });
});
