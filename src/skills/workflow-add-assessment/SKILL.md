---
name: workflow-add-assessment
description: Use when the user wants to add one or more assessments to an existing page (multiple-choice / code-output-compare / fill-in-the-blanks). Example intents — "add an MCQ about X", "add a coding exercise on Y", "add 3 questions on W", "add a fill-in-the-blanks question". Needs type + topic + target page.
---

# Workflow: add-assessment

Add one or more assessments to an existing page.

## Intake

Confirm:
1. **Assessment type** — `multiple-choice`, `code-output-compare`, or `fill-in-the-blanks`. If the user says only "add a question," ask which type.
2. **Topic / focus** — what the assessment(s) should test.
3. **Target page stem**.
4. **Count** — default 3 for MCQ; 1 for code test / FITB.

## Steps

1. Read the target page's `.md` for context.
2. Dispatch `@assessment-author` (parallel when count ≥ 2) with type, topic, LO (read from the page's JSON), and count.
3. For each returned payload: call `create_assessment` → splice the returned `embedLine` into the page markdown.
4. If 2+ embeds and the page doesn't already have a "Check your understanding" heading, add one and group the embeds under it.
5. **Skip auto-validation** — low risk for a focused add.

## Rules

- Auto-run when type + topic + target are clear.
- When count ≥ 2, fan out `@assessment-author` calls in parallel.
