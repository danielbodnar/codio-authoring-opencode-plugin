# codio-authoring-opencode

An [opencode](https://opencode.ai) plugin for authoring Codio guide assignments. Provides a `codio-orchestrator` primary agent, five subagents (outline-architect, page-author, assessment-author, source-ingester, validator), three tools (`create_page`, `create_assessment`, `validate_guide`), and twelve skills (six workflows + six reference skills).

## Install (per Codio workspace)

Add to your workspace's `startup.sh`:

```bash
# Install opencode if missing
command -v opencode >/dev/null || curl -fsSL https://opencode.ai/install | bash

# Install bun if missing (Codio boxes typically don't ship with it).
# Bun's installer needs `unzip`, which Codio boxes also typically lack.
if ! command -v bun >/dev/null; then
  command -v unzip >/dev/null || sudo apt-get update -qq && sudo apt-get install -y -qq unzip
  curl -fsSL https://bun.sh/install | bash
  export PATH="$HOME/.bun/bin:$PATH"
fi

# Pull or update the plugin
PLUGIN_DIR=".guides/secure/codio-authoring-opencode"
if [ -d "$PLUGIN_DIR/.git" ]; then
  git -C "$PLUGIN_DIR" pull --ff-only
else
  git clone --depth 1 https://github.com/<owner>/codio-authoring-opencode "$PLUGIN_DIR"
fi

# Build
cd "$PLUGIN_DIR"
bun install
bun run build

# Register with opencode — auto-discovered from ~/.config/opencode/plugins/
mkdir -p ~/.config/opencode/plugins
cat > ~/.config/opencode/plugins/codio-authoring.js <<EOF
export { default } from '$(pwd)/dist/index.js';
EOF
```

See [`startup.sh.example`](startup.sh.example) for the full version, including version pinning via `CODIO_PLUGIN_REF=<branch-or-tag>`.

## AWS credentials

The plugin's default models are AWS Bedrock cross-region inference profiles (`us.anthropic.claude-sonnet-4-6`, `us.anthropic.claude-haiku-4-5-20251001-v1:0`). Ensure the workspace has standard AWS env vars set — `AWS_REGION` plus either `AWS_PROFILE` or `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`. The plugin does not manage credentials.

## Configuration

Plugin config (optional) lives at `<workspace>/codio-authoring.json`. All fields optional:

```jsonc
{
  "defaultModels": {
    "primary": "us.anthropic.claude-sonnet-4-6",
    "cheap": "us.anthropic.claude-haiku-4-5-20251001-v1:0"
  },
  "disabledAgents": [],
  "agents": {
    "codio-orchestrator": {
      "model": "us.anthropic.claude-opus-4-7",
      "temperature": 0.1
    }
  }
}
```

## Usage

Once installed, run `opencode` from the workspace root. The orchestrator handles natural-language intents directly — no slash commands needed for authoring. Examples:

- "Start a new assignment on iterators in Python for first-year CS students."
- "Add a page on list comprehensions to the existing chapter."
- "Add 3 MCQs on for-loops to the iterators page."
- "Reorder: move the assessment page to the end."

The only slash command is `/validate-guide`, which runs the structural validator on demand.

## Development

```bash
bun install
bun test
bun run typecheck
bun run check
bun run build
```

## Architecture

See `docs/superpowers/specs/2026-05-11-codio-authoring-opencode-plugin-design.md` (in the parent monorepo) for the full design.
