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

# Register the plugin — opencode auto-discovers from ~/.config/opencode/plugins/
mkdir -p ~/.config/opencode/plugins
cat > ~/.config/opencode/plugins/codio-authoring.js <<EOF
export { default } from '$(pwd)/dist/index.js';
EOF

# Register the skills — opencode discovers SKILL.md files from
# ~/.config/opencode/skills/<name>/. Plugin source dirs aren't scanned.
mkdir -p ~/.config/opencode/skills
for d in src/skills/*/; do
  name=$(basename "$d")
  rm -rf ~/.config/opencode/skills/"$name"
  cp -r "$d" ~/.config/opencode/skills/"$name"
done
```

See [`startup.sh.example`](startup.sh.example) for the full version, including version pinning via `CODIO_PLUGIN_REF=<branch-or-tag>`.

## AWS Bedrock setup

The plugin auto-registers two AWS Bedrock model definitions in opencode's provider config:

| Plugin key | AWS Bedrock inference profile ID |
|---|---|
| `amazon-bedrock/sonnet-4-6` | `us.anthropic.claude-sonnet-4-6` |
| `amazon-bedrock/haiku-4-5`  | `us.anthropic.claude-haiku-4-5-20251001-v1:0` |

Override either by adding to your `opencode.json` (project-local) or `~/.config/opencode/config.json`:

```jsonc
{
  "provider": {
    "amazon-bedrock": {
      "models": {
        "sonnet-4-6": {
          "id": "arn:aws:bedrock:us-east-1:xxx:application-inference-profile/yyy"
        }
      }
    }
  }
}
```

Auth: set one of —

- `AWS_BEARER_TOKEN_BEDROCK` (Bedrock-specific bearer token, simplest)
- `AWS_PROFILE` (with `AWS_REGION`) — uses standard AWS CLI profile
- `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` + `AWS_REGION`

The plugin does not manage credentials; it relies on opencode's underlying AWS SDK to pick them up from the environment.

## Configuration

Plugin config (optional) lives at `<workspace>/codio-authoring.json`. All fields optional:

```jsonc
{
  "defaultModels": {
    "primary": "amazon-bedrock/sonnet-4-6",
    "cheap": "amazon-bedrock/haiku-4-5"
  },
  "disabledAgents": [],
  "agents": {
    "codio-orchestrator": {
      // To use a custom model key, first add it to the bedrock models block in
      // opencode.json: provider.amazon-bedrock.models.opus-4-7.id = <profile-id>
      "model": "amazon-bedrock/opus-4-7",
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
