# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**InnotekSEO Console** is an AI-powered terminal CLI tool that helps business users audit, fix, and generate SEO-optimized content for their websites. It runs as a TUI (terminal UI) powered by Ink/React and connects to innotekseoai.com MCP tools for SEO operations.

**Package:** `innotekseo` (published to npm)
**Target users:** Business users who subscribe to innotekseoai.com.

## Development Commands

```bash
# Install dependencies
npm install

# Build (tsup)
npm run build

# Dev mode (watch)
npm run dev

# Run all tests
npm run test

# Watch tests
npm run test:watch

# Type check
npm run typecheck

# Launch the CLI
node dist/bin/cli.js --dir /path/to/project
```

## Architecture

### Single Package — Terminal-Only CLI

This project is a refactor of the `innotekseo-webconsole` monorepo, consolidated into a single npm package with no web UI. All code lives in `src/`, tests in `test/`, CLI entry point in `bin/cli.ts`.

### Key Architecture Decisions

- **Custom ReAct agent loop** in `src/agent/runtime.ts` (~100 lines). No LangChain, no Vercel AI SDK. Direct control over the LLM conversation loop, tool dispatch, and streaming.
- **Direct LLM SDKs** — `@google/genai` (Gemini primary), `@anthropic-ai/sdk`, `openai`. Custom `LlmProvider` interface normalizes tool call formats.
- **MCP client** connects to innotekseoai.com's MCP server for 8 SEO tools. The console is a standard MCP client — never requires changes to innotekseoai.com.
- **SQLite** via better-sqlite3 (synchronous) + Drizzle ORM. Two databases: global (`~/.innotekseo/console.db`) and per-project (`.innotekseo/project.db`).
- **Encrypted keychain** — API keys stored in SQLite with AES-256-GCM, machine-local key derivation. No OS keychain dependency.
- **Filesystem sandbox** restricts agent to project directory. Blocks `.env`, credentials, secrets.
- **Ink 6 + React 19** for the TUI — streaming messages, tool approval prompts, command palette, status bar.

### Module Map

```
src/agent/           → ReAct loop, context manager, content/remediation workers
src/llm/             → LLM provider interface + Gemini/Anthropic/OpenAI adapters
src/mcp/             → MCP client for innotekseoai.com (8 tools)
src/commands/        → Slash command registry, executor, built-in commands, YAML loader
src/project/         → ProjectAdapter interface + framework adapters (HTML, Astro, Next.js, WordPress)
src/project/wordpress/  → WordPress-specific (WP-CLI, REST API, SFTP, SEO plugins)
src/tools/           → Agent tools (fs, git, scan) + ToolRegistry
src/store/           → SQLite databases, ConfigStore, HistoryStore
src/security/        → Sandbox + Keychain
src/rules/           → SEO constants, framework rules, validators
src/content/         → Fact extraction from content
src/types/           → Shared TypeScript types (agent, project)
src/terminal/        → Terminal-specific code:
  index.ts           → Launch orchestrator (onboarding → Ink render)
  session.ts         → Wires AgentRuntime + tools + commands
  stream-adapter.ts  → AgentCallbacks → Ink state bridge
  config/            → Global + project config (JSON files)
  onboarding/        → First-run wizard (enquirer-based)
  commands/          → Terminal-specific commands (/help, /settings, etc.)
  ui/                → Ink components (App, Chat, StatusBar, etc.)
bin/cli.ts           → CLI entry point (commander)
```

### ProjectAdapter Pattern

All framework adapters implement `ProjectAdapter` (in `src/project/adapter.ts`):
- `StaticHtmlAdapter` — regex-based HTML parsing
- `AstroAdapter` — gray-matter frontmatter, content collections
- `NextjsAdapter` — App Router + Pages Router, metadata exports
- `WordPressAdapter` — delegates to content client (WP-CLI or REST API) + file client (fs or SFTP)

Detection in `src/project/detector.ts`: package.json deps → marker files → HTML fallback.

### Command System

Commands in `src/commands/` have three types:
- **Simple** — single tool call (e.g., `/scan`)
- **Workflow** — chained steps with `$prev`/`$input.*`/`$project.*` variable substitution
- **Agentic** — hands prompt to the LLM agent (e.g., `/fix`)

Built-in commands in `src/commands/built-in/`. Custom commands from `.innotekseo/commands/*.yml`.

## Testing

- **Vitest** in `test/` directory. 386 tests across 42 files.
- WP-CLI calls mocked via `vi.mock("node:child_process")`
- REST API calls mocked via `vi.stubGlobal("fetch", mockFetch)`
- SFTP calls mocked via `vi.mock("ssh2-sftp-client")`
- Database tests use temp directories with `fs.mkdtempSync`
- Git tests create real temp git repos
- Test setup in `test/setup.ts`

## BYOK Model

- **Gemini** is the primary BYOK provider — powers chat reasoning AND all 4 BYOK toolkit MCP tools
- **Claude** is the secondary/alternative provider for chat
- **OpenAI** is chat-only — no toolkit integration
- Customer needs ONE Gemini key to use everything

## WordPress Integration

Three connection modes:
1. **Local** — WP-CLI + direct filesystem (DDEV, Local by Flywheel, wp-env, Docker)
2. **Remote API** — REST API + Application Passwords (any host)
3. **Remote API + SFTP** — REST API + SFTP for theme file editing

SEO plugin auto-detection: Yoast, RankMath, AIOSEO, or manual injection fallback.
