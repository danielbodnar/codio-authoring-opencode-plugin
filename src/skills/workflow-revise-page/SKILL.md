---
name: workflow-revise-page
description: Use when the user wants to edit an existing page — surgical changes to prose, examples, or callouts. Example intents — "revise the page on X", "rewrite the section about Y", "edit the page about Z". Auto-runs for additive edits; confirms before prose-overwriting changes.
---

# Workflow: revise-page

Edit an existing page.

## Intake

Confirm:
1. **Page stem**.
2. **Change** — description of what to modify (free-form). Categorize:
   - **Additive** — append/insert (e.g. "add a worked example", "add a note about edge cases"). Auto-run.
   - **Surgical replacement** — replace a paragraph or section. Restate ("I'll replace the second paragraph with ..."), then proceed unless corrected.
   - **Wholesale rewrite** — if the change amounts to a rewrite, ask whether to switch to draft mode (start the page over) instead.

## Steps

1. Dispatch `@page-author` (revise mode) with `stem` and `change`.
2. `@page-author` reads the existing `.md`, applies the smallest contiguous edit, and returns a one-line summary.
3. If the change requires a new assessment embed, do NOT splice it here — `@page-author` returns the request, and you dispatch `workflow-add-assessment` for that page.
4. **Skip auto-validation** — surgical edit; validator likely has nothing to flag.

## Rules

- Auto-run additive edits.
- Restate replacements; proceed unless corrected.
- Bounce wholesale rewrites back to the user for explicit confirmation before switching to draft mode.
