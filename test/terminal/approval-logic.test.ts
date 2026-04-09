import { describe, it, expect } from "vitest";
import { shouldRequestApproval } from "../../src/terminal/approval-logic.js";

describe("Approval logic", () => {
  it("auto-approves in autopilot mode", () => {
    expect(shouldRequestApproval("write_file", "autopilot", new Set())).toBe(false);
  });

  it("auto-approves read-only tools in supervised mode", () => {
    expect(shouldRequestApproval("read_file", "supervised", new Set())).toBe(false);
    expect(shouldRequestApproval("scan_project", "supervised", new Set())).toBe(false);
    expect(shouldRequestApproval("list_files", "supervised", new Set())).toBe(false);
    expect(shouldRequestApproval("search_files", "supervised", new Set())).toBe(false);
  });

  it("requests approval for write tools in supervised mode", () => {
    expect(shouldRequestApproval("write_file", "supervised", new Set())).toBe(true);
  });

  it("skips approval for session-allowed tools", () => {
    const allowed = new Set(["write_file"]);
    expect(shouldRequestApproval("write_file", "supervised", allowed)).toBe(false);
  });
});
