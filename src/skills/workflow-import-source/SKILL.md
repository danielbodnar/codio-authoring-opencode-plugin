---
name: workflow-import-source
description: Use when the user provides source material (file path, URL, or paste) and wants pages built from it. Example intents — "import this material", "ingest <path or URL>", "use this source to build pages". Default materials location is `.guides/secure/materials/`.
---

# Workflow: import-source

Ingest source material and build pages from it.

## Intake

Confirm:
1. **Source** — path (default lookup under `.guides/secure/materials/` if relative), URL, or paste.
2. **Scope** — building a fresh assignment, or appending pages to an existing one?
3. **Focus** (optional) — concepts, examples, exercises.

## Steps (fresh assignment)

Run `workflow-new-assignment`, but in Stage 2 dispatch `@source-ingester` with the source. The digest feeds Stage 3 (`@outline-architect`).

## Steps (appending)

1. Dispatch `@source-ingester` with the source.
2. Show the digest to the user. Ask which pages they want to add (or have `@outline-architect` propose additions, with approval).
3. For each new page: run `workflow-add-page` (intake skipped — you already have the brief).
4. Auto-run `validate_guide` at the end (multi-page change).

## Rules

- Outline gate applies to fresh-assignment branch (delegated to `workflow-new-assignment`).
- Appending branch confirms additions in one batch before writing.
