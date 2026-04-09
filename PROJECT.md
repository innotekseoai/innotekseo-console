# InnotekSEO Console

**AI-powered SEO tools for your terminal — audit, fix, and generate content for any website.**

InnotekSEO helps you audit website pages, fix SEO issues, generate schema markup, write blog posts, and optimize content for local search — all powered by AI. Point it at your website project folder and it does the rest.

- **Version:** 0.1.0
- **Package:** `innotekseo`
- **Node.js:** 20.0.0 or higher required
- **Interface:** Terminal TUI (Ink + React)

---

## Prerequisites

**Node.js 20+** is required:

```bash
node --version
# Should print v20.x.x or higher
```

**C++ build tools** (one-time, for better-sqlite3):
- **Mac:** `xcode-select --install`
- **Ubuntu/Debian:** `sudo apt install build-essential python3`
- **Windows (PowerShell as Admin):** `npm install -g windows-build-tools`

---

## Installation

```bash
npm install -g innotekseo
```

Or from source:

```bash
git clone https://github.com/innotekseoai/innotekseo-console.git
cd innotekseo-console
npm install
npm run build
npm link
```

Verify:
```bash
innotekseo --version
```

---

## Getting a Free API Key

**Gemini is recommended** — free tier, no credit card required.

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
2. Sign in with your Google account
3. Click **"Create API Key"**
4. Copy the key (starts with `AIza...`)

| Provider | Free Tier | Where to Get Key |
|---|---|---|
| **Gemini** (recommended) | Yes | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **Anthropic (Claude)** | No | [console.anthropic.com](https://console.anthropic.com) |
| **OpenAI (GPT-4)** | No | [platform.openai.com](https://platform.openai.com) |

---

## Quick Start

```bash
cd /path/to/your/website
innotekseo
```

On first launch, the setup wizard walks you through:
1. Pick an AI provider (Gemini recommended)
2. Paste your API key (stored encrypted locally)
3. Choose agent mode (supervised or autopilot)
4. Confirm project detection
5. Set your live URL (optional)

After setup, you're in the chat. Try:
```
/scan       # Scan all pages
/audit      # Full SEO audit
/fix        # Auto-fix issues
```

---

## CLI Options

```bash
innotekseo                           # Normal interactive mode
innotekseo --dir ~/other-project     # Specify a different project folder
innotekseo --no-onboarding           # Skip the setup wizard
innotekseo --provider anthropic      # Override the AI provider
innotekseo --rekey                   # Re-enter your API key
innotekseo --prompt "scan this site" # Run one command and exit
innotekseo --prompt "/audit" --quiet # Quiet mode (no tool output)
```

---

## Commands Reference

### SEO Commands

| Command | What It Does | Example |
|---|---|---|
| `/scan` | Discover all pages and list SEO issues | `/scan` |
| `/audit` | Full audit with prioritized fix plan | `/audit` |
| `/fix` | Auto-fix all issues (or a specific page) | `/fix` or `/fix about.html` |
| `/meta` | Generate optimized titles and descriptions | `/meta` |
| `/schema` | Generate JSON-LD structured data | `/schema` |
| `/newBlog` | Write a new SEO blog post | `/newBlog "Topic"` |
| `/localize` | Rewrite content for a target city | `/localize "Austin, TX"` |
| `/competitor` | Analyze content gaps vs competitors | `/competitor` |

### Terminal Commands

| Command | What It Does |
|---|---|
| `/help` | Show all available commands |
| `/settings` | Change provider, model, mode, URL, or API key |
| `/status` | Show current configuration |
| `/history` | Show recent messages |
| `/sessions` | List and resume past conversations |
| `/compact` | Summarize conversation to free context |
| `/reset` | Clear conversation and start fresh |

### Special Inputs

| Input | What It Does | Example |
|---|---|---|
| `! command` | Run a shell command | `! git status` |
| `1`, `2`, `3` | Select a suggested follow-up | (shown after commands) |

---

## Supported Website Types

| Framework | Detection | What It Can Do |
|---|---|---|
| **Static HTML** | `.html` files in root | Read/write HTML, parse meta tags, inject schema |
| **Astro** | `astro.config.*` | Frontmatter, content collections, Astro components |
| **Next.js** | `next.config.*` | App Router + Pages Router, metadata exports |
| **WordPress** | `wp-config.php` or REST API | WP-CLI, REST API, SFTP, Yoast/RankMath/AIOSEO |

### WordPress Modes

1. **Local** — WP-CLI + direct filesystem (DDEV, Local by Flywheel, Docker)
2. **Remote API** — REST API + Application Passwords
3. **Remote API + SFTP** — REST API + SFTP for theme editing

---

## How API Keys Are Stored

- Encrypted with **AES-256-GCM** in `~/.innotekseo/console.db`
- Machine-local key derivation (hostname + username)
- Never sent anywhere except the AI provider you chose
- View stored keys: `/settings` in the terminal

---

## Architecture Overview

```
bin/cli.ts              CLI entry point (commander)
src/
├── agent/              ReAct agent loop, context manager, workers
├── llm/                LLM providers (Gemini, Anthropic, OpenAI)
├── mcp/                MCP client for innotekseoai.com tools
├── commands/           Slash commands (built-in + custom YAML)
├── project/            Framework detection + adapters
├── tools/              Agent tools (filesystem, git, scan)
├── store/              SQLite + Drizzle ORM storage
├── security/           Sandbox + encrypted keychain
├── terminal/           TUI (Ink components, onboarding, config)
├── rules/              SEO thresholds and validators
├── content/            Fact extraction
└── types/              Shared TypeScript types
```

---

## Development

```bash
npm install          # Install dependencies
npm run build        # Build with tsup
npm run dev          # Watch mode
npm run test         # Run all 386 tests
npm run test:watch   # Watch tests
npm run typecheck    # TypeScript check
```

---

## Troubleshooting

### "Cannot find module better-sqlite3"
You need C++ build tools. See [Prerequisites](#prerequisites).

### "Key rejected" during setup
Make sure you copied the full API key. For Gemini, it starts with `AIza...`.

### "MCP connection failed"
Check your InnotekSEO subscription at innotekseoai.com. The MCP tools require a valid subscription.

### Agent seems stuck or looping
Type Ctrl+C to cancel the current task. Try again with a simpler prompt.

---

## License

MIT
