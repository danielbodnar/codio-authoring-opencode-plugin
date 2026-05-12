---
name: reference-project-defaults
description: Default field values and sequences for Codio assignments (points, max_attempts, layout defaults).
---

# Project defaults

Apply these defaults unless the user overrides them.

## Root index.json defaults

```json
{
  "theme": "light",
  "useSubmitButtons": true,
  "useMarkAsComplete": false,
  "hideMenu": false,
  "allowGuideClose": false,
  "protectLayout": false,
  "suppressPageNumbering": true,
  "collapsedOnStart": false,
  "hideSectionsToggle": false,
  "hideBackToDashboard": false
}
```

## Page layout defaults

- Pages with workspace files: `"layout": "2-panels-tree"`
- Conceptual pages without files: `"layout": "1-panel"`
- `"teacherOnly": false` unless the page is instructor-only content

## Assessment defaults

- `"isRandomized": true` — shuffle answer order
- `"multipleResponse": false` — single correct answer unless the user requests otherwise
- `"maxAttemptsCount": 1`
- `"showGuidanceAfterResponseOption": { "type": "Attempts", "passedFrom": 1 }` — show guidance after first attempt
- `"showExpectedAnswerOption": { "type": "Always" }`
- `"points": 20`
- `"incorrectPoints": 0`
- `"arePartialPointsAllowed": false`
- `"guidance"` should contain a brief explanation of why the correct answer is right and why each distractor is wrong, when the topic supports it

## Custom buttons

- Add process-launch buttons only when the assignment includes runnable code or commands.
- Do not add section buttons.
- Use `| terminal` when the program reads standard input.
- Keep labels short and action-oriented: `Run Code`, `Compile & Run`, `Run Tests`.

## Page flow

Standard page sequence when not otherwise specified:

1. Introduction
2. Objectives
3. Instructional content pages (one or more)
4. Formative assessment page(s)
5. Conclusion / summary

## Formatting

- Suppress page numbering in titles (`suppressPageNumbering: true`)
- Use callout blocks (`|||info`, `|||important`, etc.) for tips, warnings, and key definitions
- Use fenced code blocks with language labels for all code samples
- Keep prose clear, direct, and student-friendly

## Deliverable

- Files are written directly into the live Codio workspace as they are generated.
- Tooling itself lives in `.guides/secure/codio-authoring-opencode/` (hidden from students).

## Interpretation notes

- Follow explicit user constraints over these defaults.
- Do not impose fixed chapter counts, page counts, or word counts unless the user asked for them.
- Do not impose fixed attempts or feedback timing unless the user asked for them.
- When the topic is conceptual, do not add custom buttons.
- When the topic includes programming, add buttons only if they clearly support the learning activity.
