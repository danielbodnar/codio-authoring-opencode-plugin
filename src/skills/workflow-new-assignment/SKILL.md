---
name: workflow-new-assignment
description: Use when the user wants to start a new Codio assignment from scratch — building it from intake (topic, audience, LOs) through outline approval, scaffolding, page drafting, assessments, and validation. Example intents — "start a new assignment about X", "build a guide on Y", "create a course on Z". Assignments are flat or single-chapter only.
---

# Workflow: new-assignment

End-to-end pipeline for authoring a new Codio assignment. Single approval gate at outline. Drives the full staged pipeline; after approval, runs end-to-end.

## Stage 1: Intake

Ask for (do not skip even if the user's first message had some of these):

1. **Topic**
2. **Audience** — level, prior knowledge.
3. **Learning objectives** — if the user has none, say so; `@outline-architect` will propose candidates.
4. **Structural constraints** — page count, assessment count, anything fixed. Note: assignment is flat or single-chapter.
5. **Source materials** — file path under `.guides/secure/materials/`, URL, or paste. If none, note "design from scratch."

Detect existing assignment: if `.guides/content/index.json` exists with non-empty `order`, this is **not** a new assignment. Tell the user; ask whether they want to import additional source material (append), revise an existing page, or add new pages — then route to the matching workflow skill. Stop the new-assignment workflow.

## Stage 2: Source ingestion (conditional)

If the user provided materials, dispatch `@source-ingester` with each. Collect the digest(s). Otherwise skip.

## Stage 3: Outline

Dispatch `@outline-architect` with topic, audience, LOs, structural constraints, and any source digests. The architect returns a markdown outline (flat or single-chapter).

**APPROVAL GATE.** Show the outline to the user. Iterate. Do not proceed until the user approves.

## Stage 4: Mechanical scaffolding

Once approved:

1. Generate stems (kebab-slug + 4-hex) for every page (and the chapter folder, if single-chapter).
2. Build a planning map: `{ stem → { title, type, layout, lo, parent (root or chapter folder), needs_assessment, mcq_topic } }`.
3. Write `.guides/content/index.json` with title, defaults (see `reference-project-defaults` skill), and the root-level `order` (chapter folder + any non-chaptered pages, in order).
4. If single-chapter: create `.guides/content/<chapter-folder>/index.json` with its own `order`.

## Stage 5: Fan-out drafting

Dispatch `@page-author` (draft mode) **in parallel** — one call per page. Each call gets stem, title, type, layout, LO(s), body brief, and `assignment_context`.

Each `@page-author` returns body+metadata. You call `create_page` for each. No assessment embeds yet.

## Stage 6: Assessments

For each page flagged `needs_assessment`, dispatch `@assessment-author` (parallel when ≥2). Default `assessment_type: multiple-choice` unless the outline says otherwise; pass the page's LO, inferred topic, body for context, and `count` (default 3 for MCQ; usually 1 for code test / FITB).

After each return, call `create_assessment` with the payload, then splice the returned `embedLine` into the corresponding page markdown using the edit tool. Group multiple embeds under `## Check your understanding`.

## Stage 7: Validation

Call the `validate_guide` tool. If structural findings exist, surface them.

Optionally dispatch `@validator` for content review. If the validator flags content-quality issues, present them and pause. The user can ask you to address each — route via the relevant workflow skill (`workflow-revise-page` or `workflow-add-assessment`).

## Stage 8: Done

Summarize: title, page count (and chapter, if any), assessment count, validation status, suggested next actions.

## Rules

- Only ONE approval gate — Stage 3.
- Never write to `.guides/content/` or `.guides/assessments/` before Stage 3 is passed.
- Parallelism only within Stages 5 and 6.
- If any subagent or tool call fails, surface and stop. Do not silently continue.
- Assignment is flat or single-chapter. Never propose multi-chapter.
