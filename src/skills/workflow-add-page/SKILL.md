---
name: workflow-add-page
description: Use when the user wants to add one new page to an existing Codio assignment. Example intents — "add a page on X", "write a page titled Y in chapter Z", "add an instructional page about W". Needs title + parent (root or chapter folder).
---

# Workflow: add-page

Add a single page to an existing assignment.

## Intake

Confirm:
1. **Title**
2. **Parent** — root or the chapter folder name (if assignment is single-chapter, default to the chapter unless told root).
3. **Type** — `intro`, `objectives`, `instructional`, `assessment`, or `conclusion`. Default `instructional`.
4. **Layout** — `1-panel` or `2-panels-tree`. Default `1-panel`; if `2-panels-tree`, ask for `files`.
5. **Learning objective(s)** — at least one. If the user defers, propose candidates and confirm.
6. **Body brief** — bullets of what the page should cover.

## Steps

1. Generate stem (kebab-slug of title + 4-hex).
2. Read parent's `index.json` to confirm the page doesn't collide; note current `order`.
3. Dispatch `@page-author` (draft mode) with the brief.
4. Call `create_page` with the returned body + metadata.
5. Update parent `index.json` — append the new stem to `order` using the edit tool.
6. **Skip auto-validation** — single-page add is low-risk. User can run `/validate-guide` manually.

## Rules

- Auto-run when title + parent are clear.
- If type or LO is missing, ask inline. Do not bounce to a different workflow.
