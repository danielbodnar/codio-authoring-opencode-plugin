---
name: workflow-reorder
description: Use when the user wants to change page or section ordering. Example intents — "reorder X", "move chapter Y before Z", "rearrange pages". Always confirm new position before writing. Modifies `order` arrays in index.json.
---

# Workflow: reorder

Change page or section ordering.

## Intake

Confirm in one sentence: "Moving <X> to position <N> in <parent>. Proceed?" Wait for the user to confirm or correct.

## Steps

1. Read the relevant `index.json` (root or chapter folder).
2. Update the `order` array using the edit tool.
3. If reordering touches multiple parents (e.g. moving a page out of the chapter to root), update both index files.
4. Auto-run `validate_guide` (touches `order` arrays — exactly what the validator checks).

## Rules

- **Always confirm.** Restate the new position before writing.
- Auto-validate after every reorder.
