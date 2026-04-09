import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { GitManager } from "../../src/tools/git.js";

describe("GitManager", () => {
  let tmpDir: string;
  let git: GitManager;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-git-test-"));
    git = new GitManager(tmpDir);
    await git.init();
    const simpleGit = (await import("simple-git")).default;
    const sg = simpleGit(tmpDir);
    await sg.addConfig("user.email", "test@innotekseo.com");
    await sg.addConfig("user.name", "InnotekSEO Test");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("initializes a git repo", async () => {
    const isRepo = await git.isRepo();
    expect(isRepo).toBe(true);
  });

  it("returns status of the repo", async () => {
    const status = await git.status();
    expect(status.isClean).toBe(true);
    expect(status.files).toHaveLength(0);
  });

  it("auto-commits with [InnotekSEO] prefix", async () => {
    const filePath = path.join(tmpDir, "test.html");
    fs.writeFileSync(filePath, "<h1>Hello</h1>");
    const commitHash = await git.autoCommit("Added test page");
    expect(commitHash).toBeTruthy();
    const log = await git.log(1);
    expect(log[0]!.message).toBe("[InnotekSEO] Added test page");
  });

  it("returns diff for uncommitted changes", async () => {
    const filePath = path.join(tmpDir, "page.html");
    fs.writeFileSync(filePath, "<p>Original</p>");
    await git.autoCommit("Initial");
    fs.writeFileSync(filePath, "<p>Modified</p>");
    const diff = await git.diff();
    expect(diff).toContain("Modified");
    expect(diff).toContain("Original");
  });

  it("reverts the last commit", async () => {
    const filePath = path.join(tmpDir, "page.html");
    fs.writeFileSync(filePath, "<p>Content</p>");
    await git.autoCommit("Add page");
    await git.revertLast();
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it("returns log entries", async () => {
    const filePath = path.join(tmpDir, "a.txt");
    fs.writeFileSync(filePath, "a");
    await git.autoCommit("First");
    fs.writeFileSync(filePath, "b");
    await git.autoCommit("Second");
    const log = await git.log(2);
    expect(log).toHaveLength(2);
    expect(log[0]!.message).toBe("[InnotekSEO] Second");
    expect(log[1]!.message).toBe("[InnotekSEO] First");
  });

  it("reports not a repo for arbitrary directory", async () => {
    const otherDir = fs.mkdtempSync(path.join(os.tmpdir(), "not-a-repo-"));
    const otherGit = new GitManager(otherDir);
    const isRepo = await otherGit.isRepo();
    expect(isRepo).toBe(false);
    fs.rmSync(otherDir, { recursive: true, force: true });
  });
});
