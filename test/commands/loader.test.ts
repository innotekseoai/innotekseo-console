import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { loadYamlCommands, parseYamlCommand } from "../../src/commands/loader.js";

describe("YAML Command Loader", () => {
  let tmpDir: string;
  let commandsDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-yaml-cmd-"));
    commandsDir = path.join(tmpDir, ".innotekseo", "commands");
    fs.mkdirSync(commandsDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("parseYamlCommand", () => {
    it("parses a valid simple command", () => {
      const yaml = `
name: quick-scan
description: "Quick project scan"
category: analysis
type: simple
tool: scan_project
`;
      const cmd = parseYamlCommand(yaml, "quick-scan.yml");
      expect(cmd).not.toBeNull();
      expect(cmd!.name).toBe("quick-scan");
      expect(cmd!.type).toBe("simple");
      expect(cmd!.tool).toBe("scan_project");
      expect(cmd!.source).toBe("quick-scan.yml");
    });

    it("parses a valid workflow command", () => {
      const yaml = `
name: weekly-seo
description: "Weekly SEO health check"
category: custom
type: workflow
workflow:
  - tool: scan_project
    description: "Scanning all pages"
  - tool: mcp:get_geo_audit
    args:
      url: "$project.liveUrl"
    description: "Running GEO audit"
`;
      const cmd = parseYamlCommand(yaml, "weekly-seo.yml");
      expect(cmd).not.toBeNull();
      expect(cmd!.type).toBe("workflow");
      expect(cmd!.workflow).toHaveLength(2);
      expect(cmd!.workflow![1]!.args!.url).toBe("$project.liveUrl");
    });

    it("parses a valid agentic command", () => {
      const yaml = `
name: custom-fix
description: "Custom fix with AI"
category: custom
type: agentic
args:
  - name: page
    description: "Page to fix"
    required: true
agentPrompt: "Fix $input.page for project $project.name"
`;
      const cmd = parseYamlCommand(yaml, "custom-fix.yml");
      expect(cmd).not.toBeNull();
      expect(cmd!.type).toBe("agentic");
      expect(cmd!.agentPrompt).toContain("$input.page");
      expect(cmd!.args).toHaveLength(1);
    });

    it("returns null for YAML without required name field", () => {
      const yaml = `
description: "Missing name"
category: custom
type: simple
tool: scan_project
`;
      expect(parseYamlCommand(yaml, "bad.yml")).toBeNull();
    });

    it("returns null for YAML without required type field", () => {
      const yaml = `
name: bad
description: "Missing type"
category: custom
`;
      expect(parseYamlCommand(yaml, "bad.yml")).toBeNull();
    });

    it("returns null for invalid YAML syntax", () => {
      expect(parseYamlCommand(":::not yaml:::", "bad.yml")).toBeNull();
    });

    it("returns null for YAML with invalid type value", () => {
      const yaml = `
name: bad
description: "Bad type"
category: custom
type: invalid
`;
      expect(parseYamlCommand(yaml, "bad.yml")).toBeNull();
    });

    it("returns null for YAML with invalid category value", () => {
      const yaml = `
name: bad
description: "Bad category"
category: invalid
type: simple
tool: scan_project
`;
      expect(parseYamlCommand(yaml, "bad.yml")).toBeNull();
    });

    it("defaults category to custom when missing", () => {
      const yaml = `
name: no-cat
description: "No category"
type: simple
tool: scan_project
`;
      const cmd = parseYamlCommand(yaml, "no-cat.yml");
      expect(cmd).not.toBeNull();
      expect(cmd!.category).toBe("custom");
    });
  });

  describe("loadYamlCommands", () => {
    it("loads all valid YAML files from the commands directory", () => {
      fs.writeFileSync(
        path.join(commandsDir, "cmd1.yml"),
        'name: cmd1\ndescription: "First"\ncategory: custom\ntype: simple\ntool: scan_project\n',
      );
      fs.writeFileSync(
        path.join(commandsDir, "cmd2.yaml"),
        'name: cmd2\ndescription: "Second"\ncategory: custom\ntype: simple\ntool: scan_project\n',
      );

      const commands = loadYamlCommands(tmpDir);
      expect(commands).toHaveLength(2);
      expect(commands.map((c) => c.name).sort()).toEqual(["cmd1", "cmd2"]);
    });

    it("skips invalid YAML files without throwing", () => {
      fs.writeFileSync(
        path.join(commandsDir, "good.yml"),
        'name: good\ndescription: "Good"\ncategory: custom\ntype: simple\ntool: scan_project\n',
      );
      fs.writeFileSync(
        path.join(commandsDir, "bad.yml"),
        ":::invalid:::",
      );

      const commands = loadYamlCommands(tmpDir);
      expect(commands).toHaveLength(1);
      expect(commands[0]!.name).toBe("good");
    });

    it("returns empty array when commands directory does not exist", () => {
      const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "innotekseo-empty-"));
      const commands = loadYamlCommands(emptyDir);
      expect(commands).toHaveLength(0);
      fs.rmSync(emptyDir, { recursive: true, force: true });
    });

    it("ignores non-YAML files", () => {
      fs.writeFileSync(
        path.join(commandsDir, "readme.txt"),
        "This is not a command",
      );
      fs.writeFileSync(
        path.join(commandsDir, "cmd.yml"),
        'name: cmd\ndescription: "A command"\ncategory: custom\ntype: simple\ntool: scan_project\n',
      );

      const commands = loadYamlCommands(tmpDir);
      expect(commands).toHaveLength(1);
    });
  });
});
