---
name: reference-codio-api
description: Reference for the Codio platform API tools — fetch_course and publish_course. Course manifest format, output structure, credential requirements, and troubleshooting. Use when working with fetched courses or publishing assignments.
---

# Codio API Tools Reference

## Credentials

Both tools read credentials from environment variables. Set these on the Codio box before using either tool:

| Variable | Required | Description |
|---|---|---|
| `CODIO_CLIENT_ID` | Yes | Codio API client ID |
| `CODIO_CLIENT_SECRET` | Yes | Codio API client secret |
| `CODIO_DOMAIN` | No | Codio domain, default `codio.com` |

---

## `fetch_course` — Pull a course from Codio

Authenticates with the Codio API, downloads the course export, and writes an AI-ready project to the workspace.

### Inputs

| Field | Required | Description |
|---|---|---|
| `workspace` | Yes | Absolute path to the Codio workspace root |
| `courseId` | Yes | Codio course ID (32-char hex string) |
| `outputDir` | No | Output folder name, default `course-project` |
| `domain` | No | Codio domain, default `codio.com` |

### Output

Returns `{ outputDir, manifestPath, assignmentsCsvPath, moduleCount, assignmentCount }`.

Writes to `<outputDir>/` inside the workspace:

```
<outputDir>/
├── course-manifest.json       ← machine-readable index; source of truth for publish_course
├── course-assignments.csv     ← flat CSV for review
└── course-content/
    └── <module-folder>/
        └── <assignment-folder>/
            └── .guides/       ← guide pages, assessments, images
```

---

## `publish_course` — Push assignments back to Codio

Reads `course-manifest.json` from the project folder and publishes each assignment to Codio.

### Inputs

| Field | Required | Description |
|---|---|---|
| `manifestPath` | Yes | Absolute path to `course-manifest.json` |
| `dryRun` | No | Preview actions without making changes |
| `force` | No | Publish all, bypassing change detection |
| `module` | No | Only process this module (name or folder) |
| `assignment` | No | Only process this assignment (name or folder) |
| `changelog` | No | Changelog text applied to all publishes |
| `stack` | No | Force a specific stack ID for all assignments |

### Output

Returns `{ published, created, unchanged, skipped }`.

Writes back any new IDs to `course-manifest.json` immediately after each resource is created.

### Change detection

The tool skips existing assignments whose content hash matches the stored `contentHash` in the manifest. Pass `force: true` to bypass. New assignments (no `id`) are always published.

### Stacks

- **New assignments** always use the default stack.
- **Existing assignments** preserve their current stack unless `stack` is supplied.

---

## course-manifest.json format

Created by `fetch_course`, consumed by `publish_course`. Both tools write back IDs as resources are created/resolved.

```jsonc
{
  "schemaVersion": 2,
  "courseId": "c87b4540de108faad55c8cefe7847492",
  "exportedAt": "2026-06-12T10:00:00.000Z",
  "counts": { "modules": 2, "assignments": 6 },
  "paths": {
    "assignmentsCsv": "course-assignments.csv",
    "courseContent": "course-content"
  },
  "modules": [
    {
      "id": "...",             // Resolved or created by publish_course; written back
      "name": "Module Name",
      "folder": "module-name",
      "path": "course-content/module-name",
      "assignmentCount": 3,
      "assignments": [
        {
          "id": "...",          // Created by publish_course if empty; written back
          "name": "Assignment Name",
          "folder": "assignment-name",
          "path": "course-content/module-name/assignment-name",
          "contentHash": "..."  // Written after each successful publish; used for change detection
        }
      ]
    }
  ]
}
```

### Folder slug rules

Codio uses lowercase slugs: normalise to ASCII, lowercase, replace each non-alphanumeric character with `-`, trim leading/trailing hyphens. Example: `"1.1 – Intro"` → `"1-1---intro"`.

---

## Typical workflow

```
fetch_course(courseId)
  → course-project/course-manifest.json + course-content/...

[edit assignment pages using authoring tools]

publish_course(manifestPath, dryRun: true)   ← preview first
publish_course(manifestPath)                 ← publish for real
```

---

## Troubleshooting

| Error | Fix |
|---|---|
| `CODIO_CLIENT_ID ... must be set` | Set env vars on the box |
| `course-manifest.json not found` | Pass the absolute path to the manifest; run from or inside the project folder |
| `path not found` for an assignment | The folder referenced in the manifest doesn't exist — generate content there first |
| `Required command not found: unzip` | Install `unzip` via the box package manager |
| API 401 / auth error | Credentials are invalid or expired |
| API 429 rate limit | Library retries automatically; wait and re-run if still failing |
| `no module ID available` | Module creation failed earlier in the run — check the error above it |
