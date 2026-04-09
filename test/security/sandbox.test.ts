import { describe, it, expect } from "vitest";
import path from "node:path";
import { Sandbox } from "../../src/security/sandbox.js";

describe("Sandbox", () => {
  const sandbox = new Sandbox("/home/user/myproject");

  it("allows paths inside the project directory", () => {
    expect(sandbox.isAllowed("/home/user/myproject/index.html")).toBe(true);
    expect(sandbox.isAllowed("/home/user/myproject/src/pages/about.astro")).toBe(true);
  });

  it("blocks paths outside the project directory", () => {
    expect(sandbox.isAllowed("/home/user/other-project/file.ts")).toBe(false);
    expect(sandbox.isAllowed("/etc/passwd")).toBe(false);
    expect(sandbox.isAllowed("/home/user/myproject/../other/file.ts")).toBe(false);
  });

  it("blocks .env files", () => {
    expect(sandbox.isAllowed("/home/user/myproject/.env")).toBe(false);
    expect(sandbox.isAllowed("/home/user/myproject/.env.local")).toBe(false);
    expect(sandbox.isAllowed("/home/user/myproject/.env.production")).toBe(false);
  });

  it("blocks credential files", () => {
    expect(sandbox.isAllowed("/home/user/myproject/credentials.json")).toBe(false);
    expect(sandbox.isAllowed("/home/user/myproject/secrets.yaml")).toBe(false);
    expect(sandbox.isAllowed("/home/user/myproject/.secrets")).toBe(false);
  });

  it("validates and returns resolved path", () => {
    const result = sandbox.resolve("/home/user/myproject/src/index.ts");
    expect(result).toBe("/home/user/myproject/src/index.ts");
  });

  it("throws on disallowed path", () => {
    expect(() => sandbox.resolve("/etc/passwd")).toThrow("Path outside sandbox");
  });

  it("throws on blocked pattern", () => {
    expect(() => sandbox.resolve("/home/user/myproject/.env")).toThrow("Blocked file pattern");
  });

  it("allows .innotekseo directory", () => {
    expect(sandbox.isAllowed("/home/user/myproject/.innotekseo/config.json")).toBe(true);
  });
});
