import { describe, it, expect } from "vitest";
import { substituteVariables, type SubstitutionContext } from "../../src/commands/variables.js";

describe("substituteVariables", () => {
  const ctx: SubstitutionContext = {
    prev: '{"score":85,"issues":["missing schema"]}',
    input: { target: "homepage", city: "Austin" },
    project: { liveUrl: "https://example.com", name: "My Site" },
  };

  it("replaces $prev with previous step result", () => {
    const result = substituteVariables({ auditResultJson: "$prev" }, ctx);
    expect(result.auditResultJson).toBe('{"score":85,"issues":["missing schema"]}');
  });

  it("replaces $input.* with user args", () => {
    const result = substituteVariables(
      { targetCity: "$input.city", page: "$input.target" },
      ctx,
    );
    expect(result.targetCity).toBe("Austin");
    expect(result.page).toBe("homepage");
  });

  it("replaces $project.* with project config fields", () => {
    const result = substituteVariables({ url: "$project.liveUrl" }, ctx);
    expect(result.url).toBe("https://example.com");
  });

  it("leaves non-variable strings unchanged", () => {
    const result = substituteVariables({ key: "plain-value" }, ctx);
    expect(result.key).toBe("plain-value");
  });

  it("replaces undefined $input.* with empty string", () => {
    const result = substituteVariables({ missing: "$input.nonexistent" }, ctx);
    expect(result.missing).toBe("");
  });

  it("replaces undefined $project.* with empty string", () => {
    const result = substituteVariables({ missing: "$project.nonexistent" }, ctx);
    expect(result.missing).toBe("");
  });

  it("handles empty args object", () => {
    const result = substituteVariables({}, ctx);
    expect(result).toEqual({});
  });

  it("handles undefined args", () => {
    const result = substituteVariables(undefined, ctx);
    expect(result).toEqual({});
  });

  it("handles $prev when prev is undefined", () => {
    const result = substituteVariables(
      { data: "$prev" },
      { prev: undefined, input: {}, project: {} },
    );
    expect(result.data).toBe("");
  });

  it("replaces $prev embedded in a larger string", () => {
    const result = substituteVariables(
      { query: "audit result: $prev end" },
      { prev: "OK", input: {}, project: {} },
    );
    expect(result.query).toBe("audit result: OK end");
  });

  it("replaces multiple variables in one value", () => {
    const result = substituteVariables(
      { combined: "$project.name at $project.liveUrl" },
      ctx,
    );
    expect(result.combined).toBe("My Site at https://example.com");
  });
});
