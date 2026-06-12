---
name: codio-publish
description: Publish Codio course assignments to the Codio platform. Use when the user asks to publish, deploy, or upload assignments to Codio, or to sync course content with a Codio course. Reads course-manifest.json and creates courses, modules, and assignments as needed before publishing each one.
argument-hint: [--force] [--module <name>] [--assignment <name>] [--dry-run] [--changelog <text>] [--course-name <name>] [--stack <stack-id>]
allowed-tools: [Bash, Read, Write, Edit]
---

# Codio Publish

Publish course assignments to Codio using `course-manifest.json` as the source of truth.

## What this skill does

1. Loads credentials from `.env` (walks up from CWD to find it), overriding any existing env vars.
2. Reads `course-manifest.json` from the current working directory (the project folder).
3. Creates a Codio course if `courseId` is missing.
4. For each module: resolves or creates the module in Codio and records its ID.
5. For each assignment: creates it in Codio if the `id` field is empty, then publishes it.
   - New assignments (no prior ID) are published with the default stack.
   - Existing assignments (already have an ID) are published without a stack unless `--stack` is passed.
6. Writes back any new IDs to `course-manifest.json` immediately after each resource is created.

## Project folder layout

`course-manifest.json` and `course-content/` must live together inside a named project subfolder. The manifest must **not** be placed at the workspace root alone.

```
workspace/                     ← workspace root (contains .env)
└── my-course/                 ← project folder — cd here before running
    ├── course-manifest.json
    └── course-content/
        └── <module-folder>/
            └── <assignment-folder>/
                └── .guides/   ← or a .zip archive
```

Run the publish script from inside the project folder:
```bash
cd my-course
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js
```

## Prerequisites

Before running, verify:

1. **`.env` file** — must exist at the workspace root (the script walks up from CWD to find it):
   ```
   CODIO_CLIENT_ID=your-client-id
   CODIO_CLIENT_SECRET=your-client-secret
   CODIO_DOMAIN=codio.com              # optional, defaults to codio.com
   ```
   The `.env` is shared across all Codio skills — one file at the workspace root, not one per skill.

   Check credentials are loaded:
   ```bash
   node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js --dry-run
   ```

2. **`course-manifest.json`** — must exist in the directory you run from (the project folder). If not found, tell the user.

## Running the publish script

Run from the project folder (the directory that contains `course-manifest.json`):

```bash
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js [options]
```

### Options

| Option | Description |
|---|---|
| `--force` | Publish all assignments regardless of whether content has changed |
| `--dry-run` | Preview all actions without making any changes |
| `--module <name>` | Only process assignments in this module (name or folder) |
| `--assignment <name>` | Only process this assignment (name or folder) |
| `--changelog <text>` | Changelog message applied to all publishes |
| `--course-name <name>` | Course name to use when creating a new course |
| `--stack <stack-id>` | Force a specific stack for all assignments in this run (overrides default) |

### Example: dry run first, then publish

```bash
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js --dry-run
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js
```

### Example: publish one module

```bash
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js --module "Basic Skills"
```

### Example: publish one assignment

```bash
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js --assignment "Printing"
```

### Example: publish with a custom stack

```bash
node ~/.config/opencode/skills/codio-publish/scripts/codio-publish.js --stack e0195698-d647-4490-8834-350583b532eb:latest
```

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `CODIO_CLIENT_ID` | Yes | Codio API client ID |
| `CODIO_CLIENT_SECRET` | Yes | Codio API client secret |
| `CODIO_DOMAIN` | No | Codio domain, default `codio.com` |

## Assignment content

The script looks for content in the `path` field of each assignment in the manifest (e.g. `course-content/basic-skills/printing`). It handles two layouts automatically:

- **Zip archive** — the folder contains a `.zip` file. Published via `publishArchive`.
- **Extracted guide** — the folder contains a `.guides/` directory or other files. Published via `publish`.

## Stacks

- **New assignments** (no `id` in the manifest) are always published with the default stack.
- **Existing assignments** (already have an `id`) are published without a stack by default.
- **`--stack <stack-id>`** forces a specific stack for all assignments in the current run.

## Change detection (default behaviour)

The script skips existing assignments whose content has not changed since the last publish. Change detection uses a SHA-256 fingerprint stored as `contentHash` in `course-manifest.json`. Pass `--force` to bypass it.

## Troubleshooting

| Error | Fix |
|---|---|
| `CODIO_CLIENT_ID ... must be set` | Create or fix `.env` at workspace root |
| `course-manifest.json not found` | Run from the project folder, not the workspace root |
| `path not found` for an assignment | The folder referenced in the manifest doesn't exist — generate or place content there first |
| API 401 / auth error | Credentials in `.env` are invalid or expired |
| API 429 rate limit | The library retries automatically; wait and re-run if it still fails |
