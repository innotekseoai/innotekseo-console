import { describe, it, expect, vi } from "vitest";
import type {
  LlmProvider,
  LlmRequest,
  LlmResponse,
  LlmStreamEvent,
  NormalizedToolCall,
} from "../../src/llm/provider.js";
import { GeminiProvider } from "../../src/llm/gemini.js";
import { AnthropicProvider } from "../../src/llm/anthropic.js";
import { OpenAIProvider } from "../../src/llm/openai.js";
import type { UnifiedToolDef } from "../../src/llm/tool-schema.js";
import { toGeminiTool, toAnthropicTool, toOpenAITool } from "../../src/llm/tool-schema.js";

describe("LLM Provider Interface", () => {
  const sampleTool: UnifiedToolDef = {
    name: "read_file",
    description: "Read a file from the project",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path to read" },
      },
      required: ["path"],
    },
  };

  describe("Tool Schema Conversion", () => {
    it("converts to Gemini tool format", () => {
      const geminiTool = toGeminiTool(sampleTool);
      expect(geminiTool).toEqual({
        name: "read_file",
        description: "Read a file from the project",
        parameters: {
          type: "object",
          properties: { path: { type: "string", description: "File path to read" } },
          required: ["path"],
        },
      });
    });

    it("converts to Anthropic tool format", () => {
      const anthropicTool = toAnthropicTool(sampleTool);
      expect(anthropicTool).toEqual({
        name: "read_file",
        description: "Read a file from the project",
        input_schema: {
          type: "object",
          properties: { path: { type: "string", description: "File path to read" } },
          required: ["path"],
        },
      });
    });

    it("converts to OpenAI tool format", () => {
      const openaiTool = toOpenAITool(sampleTool);
      expect(openaiTool).toEqual({
        type: "function",
        function: {
          name: "read_file",
          description: "Read a file from the project",
          parameters: {
            type: "object",
            properties: { path: { type: "string", description: "File path to read" } },
            required: ["path"],
          },
        },
      });
    });
  });

  describe("Provider Constructors", () => {
    it("creates a GeminiProvider", () => {
      const provider = new GeminiProvider("fake-key", "gemini-2.5-flash");
      expect(provider.name).toBe("gemini");
      expect(provider.model).toBe("gemini-2.5-flash");
    });

    it("creates an AnthropicProvider", () => {
      const provider = new AnthropicProvider("fake-key", "claude-sonnet-4-20250514");
      expect(provider.name).toBe("anthropic");
      expect(provider.model).toBe("claude-sonnet-4-20250514");
    });

    it("creates an OpenAIProvider", () => {
      const provider = new OpenAIProvider("fake-key", "gpt-4o");
      expect(provider.name).toBe("openai");
      expect(provider.model).toBe("gpt-4o");
    });
  });
});
