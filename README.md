<p align="center">
  <strong>InnotekSEO Console</strong><br>
  AI-powered SEO from your terminal
</p>

<p align="center">
  <a href="#installation">Installation</a> &middot;
  <a href="#quick-start">Quick Start</a> &middot;
  <a href="#commands">Commands</a> &middot;
  <a href="#connecting-to-innotekseoai">InnotekSEO Tools</a> &middot;
  <a href="#supported-websites">Supported Websites</a>
</p>

---

Audit your website, fix SEO problems, generate schema markup, write blog posts, and optimize for local search — all from your command line. InnotekSEO Console is an AI-powered terminal tool that reads your website project files and helps you improve them.

**What it does:**

- Scans your website and finds SEO problems (missing titles, descriptions, schema)
- Fixes issues automatically — the AI reads your files, generates fixes, and writes them back
- Generates JSON-LD structured data for every page
- Writes SEO blog posts from a topic
- Localizes content for specific cities
- Analyzes competitors and finds content gaps

**Works with** static HTML, Astro, Next.js, and WordPress sites.

---

## Prerequisites

### Node.js 20 or newer

Open your terminal and check:

```bash
node --version
```

You should see `v20.x.x` or higher. If not, install Node.js:

- **Windows / Mac** — Download from [nodejs.org](https://nodejs.org) (choose LTS)
- **Ubuntu / Debian** — `sudo apt update && sudo apt install nodejs npm`
- **Mac with Homebrew** — `brew install node`

### C++ Build Tools (one-time)

InnotekSEO uses a fast local database (SQLite) that needs C++ tools to compile during install. This is a one-time setup:

**Mac:**
```bash
xcode-select --install
```

**Ubuntu / Debian:**
```bash
sudo apt install build-essential python3
```

**Windows** (open PowerShell as Administrator):
```bash
npm install -g windows-build-tools
```

---

## Installation

### From npm (recommended)

```bash
npm install -g innotekseo
```

### From source

```bash
git clone https://github.com/innotekseoai/innotekseo-console.git
cd innotekseo-console
npm install
npm run build
npm link
```

### Verify it works

```bash
innotekseo --version
# 0.1.0
```

---

## Getting an AI API Key

InnotekSEO needs an AI provider to work. **Google Gemini is recommended** — it has a generous free tier with no credit card required.

### How to get a Gemini API key (free)

1. Go to **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)**
2. Sign in with your Google account
3. Click **"Create API Key"**
4. Copy the key — it starts with `AIza...`
5. Keep it safe. You'll paste it during setup.

### Alternative providers

| Provider | Free Tier | Key URL |
|---|---|---|
| **Gemini** (recommended) | Yes | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **Anthropic** (Claude) | No — pay-as-you-go | [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) |
| **OpenAI** (GPT-4o) | No — pay-as-you-go | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) |

> Gemini powers both the AI chat **and** the InnotekSEO toolkit tools (bulk meta, schema, localizer, competitor analysis). Anthropic and OpenAI work as chat-only alternatives.

---

## Quick Start

### Step 1 — Navigate to your website project

```bash
cd /path/to/your/website
```

Don't have a project yet? Create a quick test:

```bash
mkdir ~/test-site && cd ~/test-site
echo '<html><head><title>My Site</title></head><body><h1>Hello World</h1></body></html>' > index.html
```

### Step 2 — Launch InnotekSEO

```bash
innotekseo
```

### Step 3 — First-time setup wizard

On your first launch, the wizard walks you through everything. Here's exactly what you'll see:

```
  InnotekSEO Terminal v0.1.0
  AI-powered SEO from your command line

  Let's get you set up in about 60 seconds.
  Press Ctrl+C at any time to quit.
  ────────────────────────────────────────────────
```

**Choose your AI provider:**

```
? Which AI provider do you want to use?
  > gemini      (recommended, free tier available)
    anthropic   (Claude)
    openai      (GPT-4o)
```

Press Enter to select Gemini (the default).

**Paste your API key:**

```
  Get a key at: https://aistudio.google.com/apikey
  Keys are stored encrypted in ~/.innotekseo/console.db

? gemini API key: ****************************
  Validating key...
  ✓ Key verified. Saved securely.
```

> Your key is encrypted with AES-256-GCM and stored locally. It is never sent anywhere except to your chosen AI provider.

**Choose agent mode:**

```
? How carefully should the agent work?
  > supervised   (asks before changing files — recommended)
    autopilot    (changes files freely, review at the end)
```

**Supervised** means the AI asks before editing each file. **Autopilot** means it works independently and you review at the end. Choose supervised if you're trying it for the first time.

**Connect InnotekSEO tools (optional):**

```
  InnotekSEO tools (competitor analysis, bulk meta/schema, localizer)
  require an innotekseoai.com subscription key.
  Get one at: https://innotekseoai.com/dashboard/api-keys

? Skip for now? (local tools only) (y/N)
```

If you have an innotekseoai.com subscription, enter your key now. Otherwise press `y` to skip — you can add it later with `/connect`. See [Connecting to InnotekSEO](#connecting-to-innotekseoai) below.

**Confirm your project:**

```
  Detecting your project...

  ✓ Framework detected: html
  ✓ Project name: my-website
  ✓ Directory: /home/user/my-website

? Is this correct? (Y/n) Y
? Brand/business display name (My Website):
```

**Set your live URL (optional):**

```
  What is your site's live URL? (used for GEO audits)
  Leave blank to skip — you can set this later with /settings url

? URL: https://mywebsite.com
```

**Done!**

```
  ✓ All set! Configuration saved.
  ────────────────────────────────────────────────

  Type your first message or try a command:
    /audit     Run a full SEO audit
    /scan      Scan your project files
    /help      See all commands

  >
```

### Step 4 — Try your first command

Type `/scan` and press Enter:

```
> /scan
```

```
┌──────────────────────────────────────────────────┐
│                                                   │
│  You: /scan                                       │
│                                                   │
│  InnotekSEO                                       │
│    ⚡ Scanning project...                          │
│    ✓ Scanning project — done                      │
│                                                   │
│    ## Scan Results                                 │
│    - 3 pages, 0 blog posts                        │
│    - 2 issues across 2 pages                      │
│    - 1 page has no issues                         │
│                                                   │
│  Try: [1] /audit  [2] /newBlog                    │
│                                                   │
│┌────────────────────────────────────────────────┐ │
││ gemini · gemini-2.5-flash · supervised · my-site│ │
│└────────────────────────────────────────────────┘ │
│  > _                                              │
└──────────────────────────────────────────────────┘
```

---

## Connecting to InnotekSEO

An [innotekseoai.com](https://innotekseoai.com) subscription unlocks 8 remote SEO tools that go beyond local file editing:

| Tool | What it does |
|---|---|
| **GEO Audit** | Full audit of your live site with scored report |
| **Competitor Research** | Analyze competitor sites and find content gaps |
| **Remediation Strategy** | AI-generated fix plan prioritized by impact |
| **HTML Fix** | Generate specific HTML fixes for audit findings |
| **Bulk Meta** | Generate optimized title + description for all pages |
| **Bulk Schema** | Generate JSON-LD structured data for all pages |
| **Localizer** | Rewrite pages targeting a specific city |
| **Counter-Measure** | Generate content to outrank competitor pages |

### How to get your InnotekSEO API key

1. Go to **[innotekseoai.com](https://innotekseoai.com)** and sign up or log in
2. Navigate to **Dashboard > API Keys** ([innotekseoai.com/dashboard/api-keys](https://innotekseoai.com/dashboard/api-keys))
3. Click **"Create New Key"**
4. Copy the key

### Adding your key during setup

When the setup wizard asks:

```
  InnotekSEO tools (competitor analysis, bulk meta/schema, localizer)
  require an innotekseoai.com subscription key.
  Get one at: https://innotekseoai.com/dashboard/api-keys

? Skip for now? (local tools only) (y/N) N

? innotekseoai.com API key: ****************************
  Validating key...
  ✓ InnotekSEO key verified. Saved securely.
```

### Adding your key after setup

If you skipped during setup, you can connect anytime using the `/connect` command:

```
> /connect

  InnotekSEO tools (competitor analysis, bulk meta/schema, localizer)
  require an innotekseoai.com subscription key.
  Get one at: https://innotekseoai.com/dashboard/api-keys

? innotekseoai.com API key: ****************************
  Validating key...
  ✓ InnotekSEO key verified. Saved securely.
  ✓ Connected to InnotekSEO MCP server — 8 tools available
```

Or use `/settings key innotekseo` to update the key:

```
> /settings key innotekseo

? innotekseoai.com API key: ****************************
  ✓ Key updated.
```

### What works without an InnotekSEO key

You can still use all local tools without a subscription:

| Works without key | Requires InnotekSEO key |
|---|---|
| `/scan` — scan project files | `/audit` — GEO audit on live site |
| `/fix` — auto-fix local files | `/competitor` — competitor analysis |
| Chat — ask questions, get help | `/meta` — bulk meta generation |
| File editing tools | `/schema` — bulk schema generation |
| Git tools | `/localize` — city localization |
| Project detection | Counter-measure content |

---

## Commands

### SEO Commands

| Command | What it does | Example |
|---|---|---|
| `/scan` | Discover all pages and list SEO issues | `/scan` |
| `/audit` | Full GEO audit with prioritized fix plan | `/audit` |
| `/fix` | Auto-fix all issues (or one specific page) | `/fix` or `/fix about.html` |
| `/meta` | Generate optimized titles and descriptions | `/meta` |
| `/schema` | Generate JSON-LD structured data | `/schema` |
| `/newBlog` | Write a new SEO blog post | `/newBlog "Local SEO Tips for Dentists"` |
| `/localize` | Rewrite content for a target city | `/localize "Denver, CO"` |
| `/competitor` | Analyze content gaps vs competitors | `/competitor` |

### Terminal Commands

| Command | What it does |
|---|---|
| `/help` | Show all available commands |
| `/settings` | Change provider, model, mode, URL, or API key |
| `/status` | Show current configuration |
| `/model` | Switch LLM model (e.g., `/model gemini-2.5-pro`) |
| `/history` | Show recent messages |
| `/sessions` | List and resume past conversations |
| `/compact` | Summarize conversation to free context space |
| `/reset` | Clear conversation and start fresh |
| `/plan` | Plan a command without executing (e.g., `/plan fix`) |
| `/act` | Execute the last `/plan` |
| `/write` | Generate content with the content worker (e.g., `/write blog post about X`) |
| `/connect` | Connect to InnotekSEO MCP tools |
| `/bug` | Open a pre-filled GitHub issue |
| `/exit` | Exit the terminal |

### Special Inputs

| Input | What it does | Example |
|---|---|---|
| `! command` | Run a shell command directly | `! git status` |
| `1`, `2`, `3` | Select a suggested follow-up | (shown after commands) |

### Keyboard Shortcuts

| Key | What it does |
|---|---|
| **Enter** | Send message |
| **Up / Down** | Navigate message history |
| **/** | Open command palette |
| **Ctrl+C** | Cancel current task (or exit if idle) |
| **Ctrl+L** | Clear screen |
| **Escape** | Close command palette |

---

## Sample Runs

### Scan your site and fix all issues

```
> /scan

  ⚡ Scanning project...
  ✓ Scanning project — done

  ## Scan Results
  - 5 pages, 2 blog posts
  - 8 issues across 4 pages
  - 3 pages have no issues

  Issues found:
  - index.html: missing meta description
  - about.html: missing meta description, missing JSON-LD schema
  - services.html: title too long (82 chars), missing JSON-LD schema
  - blog/seo-tips.html: missing JSON-LD schema

> /fix

  ⚡ Reading index.html...
  ⚡ Editing index.html — adding meta description
  ? Write changes to index.html? (Y/n) Y
  ✓ index.html updated

  ⚡ Reading about.html...
  ⚡ Editing about.html — adding meta description + Article schema
  ? Write changes to about.html? (Y/n) Y
  ✓ about.html updated

  ⚡ Reading services.html...
  ⚡ Editing services.html — shortening title, adding Service schema
  ? Write changes to services.html? (Y/n) Y
  ✓ services.html updated

  ⚡ Reading blog/seo-tips.html...
  ⚡ Editing blog/seo-tips.html — adding BlogPosting schema
  ? Write changes to blog/seo-tips.html? (Y/n) Y
  ✓ blog/seo-tips.html updated

  ## Summary
  ✓ 4 files updated, 8 issues fixed
```

### Run a GEO audit (requires InnotekSEO key)

```
> /audit

  ⚡ Running GEO audit on https://mywebsite.com...
  ✓ Audit complete — analysisId: abc123

  ## GEO Audit Results
  Overall Score: 6.2/10

  | Page          | Entity | Facts | Schema | Citation | Score |
  |---------------|--------|-------|--------|----------|-------|
  | /             | 8/10   | 5/10  | 7/10   | 6/10     | 6.5   |
  | /about        | 7/10   | 4/10  | 3/10   | 5/10     | 4.8   |
  | /services     | 9/10   | 7/10  | 8/10   | 7/10     | 7.8   |

  Weakest page: /about (4.8/10) — this drags down your site score.

  Recommended: Run /fix to generate and apply fixes.
```

### Generate a blog post

```
> /newBlog "5 Local SEO Tips for Small Restaurants"

  ⚡ Generating blog post...
  ⚡ Writing blog/5-local-seo-tips-for-small-restaurants.html
  ? Write new file? (Y/n) Y
  ✓ Blog post created: blog/5-local-seo-tips-for-small-restaurants.html

  Created:
  - 650 words, 12 verifiable facts
  - JSON-LD BlogPosting schema included
  - Meta title: "5 Local SEO Tips for Small Restaurants | My Website"
  - Meta description: "Practical local SEO strategies..."
```

### Localize a page for a city

```
> /localize "Austin, TX"

  ⚡ Localizing index.html for Austin, TX...
  ⚡ Editing index.html — adding Austin references, local keywords
  ? Write changes to index.html? (Y/n) Y
  ✓ index.html localized for Austin, TX

  Changes:
  - H1 updated to include "Austin, TX"
  - Added local references in body text
  - Updated LocalBusiness schema with Austin address
  - Meta description includes "Austin"
```

### Analyze competitors

```
> /competitor

  ⚡ Running competitor research for https://mywebsite.com...
  ✓ Analysis complete

  ## Competitor Analysis
  Compared against top 5 ranking competitors.

  Content gaps found:
  1. FAQ page — 4/5 competitors have one, you don't
  2. Pricing page — 3/5 competitors show pricing
  3. Blog content — competitors average 12 posts, you have 2

  Recommended actions:
  - Create an FAQ page with 10+ questions
  - Add a pricing page with structured data
  - Write 5 blog posts targeting long-tail keywords

  Run /fix to generate these pages.
```

### Use chat to ask questions

```
> What's wrong with my about page?

  I'll read your about page and check for issues.

  ⚡ read_file about.html
  ✓ read_file — done (2ms)

  I found 3 issues with about.html:

  1. **Missing meta description** — Search engines will auto-generate one,
     which is usually worse than writing your own.
  2. **No JSON-LD schema** — Add an Organization or AboutPage schema so
     search engines understand what this page is about.
  3. **H1 doesn't include brand name** — Change "About Us" to
     "About My Website — Our Story" for better entity clarity.

  Want me to fix these? Type /fix about.html
```

---

## Configuration

All configuration is stored locally on your machine.

### Global config

Stored in `~/.innotekseo/config.json`:

```json
{
  "provider": "gemini",
  "model": "gemini-2.5-flash",
  "agentMode": "supervised",
  "theme": "dark",
  "completedOnboarding": true
}
```

### Project config

Stored in `.innotekseo/config.json` inside your project directory:

```json
{
  "projectName": "my-website",
  "brandName": "My Website",
  "framework": "html",
  "liveUrl": "https://mywebsite.com",
  "agentMode": "",
  "model": ""
}
```

Project settings override global settings when set.

### API keys

Stored encrypted in `~/.innotekseo/console.db` using AES-256-GCM with machine-local key derivation (hostname + username). Keys are never sent anywhere except to the provider you chose.

### Changing settings

Use `/settings` in the terminal to change any configuration:

```
> /settings provider      # Switch AI provider
> /settings model         # Change model
> /settings mode          # Switch supervised/autopilot
> /settings url           # Set your live site URL
> /settings key gemini    # Update your Gemini API key
> /settings key innotekseo # Update your InnotekSEO key
```

Or change the model directly:

```
> /model gemini-2.5-pro
  ✓ Model switched to gemini-2.5-pro
```

---

## CLI Options

```bash
innotekseo                             # Normal interactive mode
innotekseo --dir ~/other-project       # Specify a different project folder
innotekseo --no-onboarding             # Skip the setup wizard
innotekseo --provider anthropic        # Override the AI provider
innotekseo --rekey                     # Re-enter your API key
innotekseo --prompt "scan this site"   # Run one command and exit (scripting)
innotekseo --prompt "/audit" --quiet   # Quiet mode (results only, no tool output)
innotekseo --version                   # Show version
innotekseo --help                      # Show all options
```

### Non-interactive mode

Use `--prompt` to run a single command and exit. Useful for scripts and CI:

```bash
# Scan a project and print results
innotekseo --dir ~/my-site --prompt "/scan" --quiet

# Audit and save output
innotekseo --dir ~/my-site --prompt "/audit" --quiet > audit-results.txt
```

---

## Supported Websites

| Framework | How it's detected | What InnotekSEO can do |
|---|---|---|
| **Static HTML** | `.html` files in project root | Read/write HTML, parse meta tags, inject JSON-LD schema |
| **Astro** | `astro.config.mjs` or `astro` in package.json | Edit frontmatter, content collections, Astro components |
| **Next.js** | `next.config.js` or `next` in package.json | App Router + Pages Router metadata, React components |
| **WordPress** | `wp-config.php`, WP-CLI, or REST API | Posts, pages, SEO plugins (Yoast, RankMath, AIOSEO) |

### WordPress setup

WordPress has three connection modes depending on your hosting:

**Local WordPress** (DDEV, Local by Flywheel, Docker):
- Detected automatically via `wp-config.php`
- Uses WP-CLI for content and direct filesystem for theme files
- No additional configuration needed

**Remote WordPress** (any host — GoDaddy, IONOS, WordPress.com, etc.):
- Connect via REST API with Application Passwords
- Set up in `/settings` with your site URL and credentials

**Remote WordPress + SFTP** (for theme file editing):
- REST API for content + SFTP for direct theme file access
- Configure SFTP credentials in `/settings`

---

## Project Files Created

When you first set up a project, InnotekSEO creates these files:

| File | Purpose |
|---|---|
| `.innotekseo/config.json` | Project settings (framework, URL, name) |
| `.innotekseo/INNOTEKSEO.md` | Project-specific editing rules for the AI |
| `.innotekseo/project.db` | Conversation history, audit results, content inventory |
| `seo.md` | SEO & GEO compliance rules (the AI follows these when editing) |

You can edit `seo.md` and `.innotekseo/INNOTEKSEO.md` to customize how the AI works on your project — add brand voice rules, protected content, or project-specific instructions.

---

## Returning to a Project

Next time you run `innotekseo` in the same folder, setup is skipped entirely:

```bash
cd ~/my-website
innotekseo
# → Launches instantly, no questions asked
```

If there's a recent conversation, it asks if you want to resume:

```
? Resume last session "Terminal session"? (y/N)
```

---

## Troubleshooting

### "Cannot find module better-sqlite3"

You need C++ build tools installed. See [Prerequisites](#prerequisites), then run:

```bash
npm rebuild better-sqlite3
```

### "Key rejected" during setup

Make sure you copied the full API key. For Gemini, it starts with `AIza...`. You can try again:

```bash
innotekseo --rekey
```

### "MCP connection failed" / "Could not connect to InnotekSEO MCP server"

- Check your subscription is active at [innotekseoai.com/dashboard](https://innotekseoai.com/dashboard)
- Make sure you copied the correct API key from [innotekseoai.com/dashboard/api-keys](https://innotekseoai.com/dashboard/api-keys)
- Try reconnecting: `/connect` or `/settings key innotekseo`

### Agent seems stuck or keeps looping

Press **Ctrl+C** to cancel the current task. Then try a simpler prompt. If it persists, run `/reset` to start a fresh conversation.

### "Framework not detected"

If InnotekSEO can't auto-detect your framework, it will ask you to choose manually during setup. You can also set it in `.innotekseo/config.json`.

### Want to start fresh?

Delete the global config to reset everything:

```bash
rm -rf ~/.innotekseo
```

Or delete just the project config:

```bash
rm -rf .innotekseo
```

---

## Development

```bash
npm install            # Install dependencies
npm run build          # Build with tsup
npm run dev            # Watch mode (rebuild on changes)
npm run test           # Run all 386 tests
npm run test:watch     # Watch tests
npm run typecheck      # TypeScript type check
```

### Project structure

```
bin/cli.ts              CLI entry point
src/
├── agent/              ReAct agent loop, context manager, workers
├── llm/                LLM providers (Gemini, Anthropic, OpenAI)
├── mcp/                MCP client for innotekseoai.com
├── commands/           Slash commands (8 built-in + custom YAML)
├── project/            Framework detection + adapters
├── tools/              Agent tools (filesystem, git, scan)
├── store/              SQLite + Drizzle ORM
├── security/           Sandbox + encrypted keychain
├── terminal/           TUI (Ink components, onboarding, config)
├── rules/              SEO thresholds and validators
├── content/            Fact extraction
└── types/              Shared TypeScript types
test/                   42 test files, 386 tests
```

---

## License

MIT — see [LICENSE](LICENSE) for details.
