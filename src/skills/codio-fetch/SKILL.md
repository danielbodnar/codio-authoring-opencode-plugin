---
name: codio-fetch
description: Fetch and export an existing Codio course into an AI-ready local project. Use when the user asks to fetch, export, download, pull, or import a course from Codio, or to create a local AI-ready project from an existing Codio course.
argument-hint: [--course-id <id>] [--output-dir <path>] [--domain <domain>]
allowed-tools: [Bash, Read, Write, Edit]
---

# Codio Fetch

Export an existing Codio course into a clean, AI-ready local project that can be edited and re-published with `codio-publish`.

## What this skill does

1. Loads credentials from `.env` at the workspace root (the Codio assignment directory).
2. Authenticates with the Codio API using `CODIO_CLIENT_ID` and `CODIO_CLIENT_SECRET`.
3. Fetches course metadata and builds a `course-manifest.json` with all module and assignment IDs.
4. Downloads the course source export ZIP from Codio.
5. Extracts the ZIP into `course-content/`, expanding nested `.tar.zst` assignment archives.
6. Writes `course-assignments.csv` as a flat index for easy review.
7. Cleans up temporary download files.

The output is a self-contained project folder ready for `codio-publish` to read back.

## Output structure

```
<output-dir>/                  ← default: ./course-project
├── course-manifest.json       ← machine-readable index with all IDs and paths
├── course-assignments.csv     ← flat CSV listing all modules and assignments
└── course-content/
    └── <module-folder>/
        └── <assignment-folder>/
            └── .guides/       ← guide pages, assessments, images
```

The `<output-dir>` is always a named subfolder, never at the workspace root itself.

## Prerequisites

Before running, verify:

1. **`.env` file** — must exist at the workspace root:
   ```
   CODIO_CLIENT_ID=your-client-id
   CODIO_CLIENT_SECRET=your-client-secret
   CODIO_COURSE_ID=your-course-id      # optional if passing --course-id
   CODIO_DOMAIN=codio.com              # optional, defaults to codio.com
   ```
   The script finds `.env` by walking up from the current directory, so it works from anywhere inside the workspace.

2. **Check `.env` is in place:**
   ```bash
   [ -f .env ] && echo "found" || echo "missing — create .env before running"
   ```

3. **Required system tools:** `node`, `unzip`, `tar`, `find`

## Running the export

Run from the workspace root (the Codio assignment directory):

```bash
bash ~/.config/opencode/skills/codio-fetch/scripts/run-course-export.sh --course-id <id>
```

### Options

| Option | Description |
|---|---|
| `--course-id <id>` | Codio course ID (overrides `CODIO_COURSE_ID` from `.env`) |
| `--output-dir <path>` | Output project folder (default: `./course-project`) |
| `--domain <domain>` | Codio domain (default: `codio.com` or `CODIO_DOMAIN` from `.env`) |

### Examples

```bash
# Use course ID from .env, output to ./course-project
bash ~/.config/opencode/skills/codio-fetch/scripts/run-course-export.sh

# Specify course ID and custom output folder
bash ~/.config/opencode/skills/codio-fetch/scripts/run-course-export.sh \
  --course-id c87b4540de108faad55c8cefe7847492 \
  --output-dir ./my-java-course

# Use a staging Codio domain
bash ~/.config/opencode/skills/codio-fetch/scripts/run-course-export.sh \
  --course-id c87b4540de108faad55c8cefe7847492 \
  --domain codio.co.uk
```

## How credentials are loaded

The shell script walks up from the current directory looking for `.env`, then sources it with `set -a; . .env; set +a`. Values in `.env` **override** anything already in the environment.

The `.env` is shared across all Codio skills (`codio-fetch`, `codio-publish`). There is one `.env` at the workspace root, not one per skill.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `CODIO_CLIENT_ID` | Yes | Codio API client ID |
| `CODIO_CLIENT_SECRET` | Yes | Codio API client secret |
| `CODIO_COURSE_ID` | No | Course ID (can be passed as `--course-id` instead) |
| `CODIO_DOMAIN` | No | Codio domain, default `codio.com` |

## After the export

- Open `<output-dir>/course-manifest.json` to see the full module/assignment hierarchy with IDs.
- Open `<output-dir>/course-assignments.csv` for a flat spreadsheet view.
- Assignment content is in `<output-dir>/course-content/<module>/<assignment>/`.
- Use `codio-publish` to push edits back to Codio — the manifest with existing IDs is already in place.

## Troubleshooting

| Error | Fix |
|---|---|
| `Missing required environment variable: CODIO_CLIENT_ID` | Create or fix `.env` at workspace root |
| `Missing course id` | Pass `--course-id <id>` or set `CODIO_COURSE_ID` in `.env` |
| `Required command not found: unzip` | Install `unzip` via your package manager |
| API 401 / auth error | Credentials in `.env` are invalid or expired |

## Manifest format

`course-manifest.json` produced by this skill is directly compatible with `codio-publish`. All assignment IDs are pre-populated, so a subsequent publish run will update existing assignments rather than create new ones.

```jsonc
{
  "schemaVersion": 2,
  "courseId": "...",
  "exportedAt": "...",
  "counts": { "modules": 2, "assignments": 6 },
  "paths": {
    "assignmentsCsv": "course-assignments.csv",
    "courseContent": "course-content"
  },
  "modules": [
    {
      "name": "Module Name",
      "folder": "module-name",
      "path": "course-content/module-name",
      "assignmentCount": 3,
      "assignments": [
        {
          "id": "...",
          "name": "Assignment Name",
          "folder": "assignment-name",
          "path": "course-content/module-name/assignment-name"
        }
      ]
    }
  ]
}
```
