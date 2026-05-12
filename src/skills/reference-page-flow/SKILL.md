---
name: reference-page-flow
description: Page sequence patterns — intro / objectives / instructional / assessment / conclusion ordering. Use when designing assignment structure or planning page types.
---

# Page flow patterns

This reference is loaded by `outline-architect` and `page-author`. It defines standard sequences of page types for common assignment shapes.

## Default sequence (apply when user gives no other instruction)

1. **Introduction** — sets context, motivation, and what the assignment will cover. Short. No assessment.
2. **Objectives** — lists what learners will know or be able to do after completing the assignment. One bulleted list, derived from the learning objectives provided at intake.
3. **Instructional pages** — one or more pages, each focused on one concept or sub-skill. Roughly one LO per page when the assignment is well-decomposed.
4. **Formative assessment(s)** — embedded MCQs on a dedicated assessment page, OR embedded inline at the end of the relevant instructional page. Single approach per assignment unless the user requests otherwise.
5. **Conclusion / summary** — reinforces the most important concepts and points to next steps. No assessment.

## Variants

### Lab-style assignment (heavy hands-on)

```
Introduction → Objectives → Setup page (workspace files) → Walkthrough page(s) → Try-it-yourself page (with custom button) → Assessment → Conclusion
```

Use `2-panels-tree` layout for any page with workspace files; `1-panel` for purely conceptual pages.

### Assessment-only assignment (review/quiz)

```
Introduction → Objectives → Assessment page(s) → Conclusion
```

Skip instructional pages entirely.

### Multi-chapter assignment

Each chapter follows the default sequence internally. The root `index.json` `order` array references chapter folders; each chapter's `index.json` references its pages.

## Chaptering rules

- Use chapters when the assignment has ≥ 2 distinct topic groupings AND ≥ ~6 pages total.
- Don't chapter a 3-page assignment. The overhead exceeds the navigational value.
- Within a chapter, follow the default sequence; the introduction and conclusion can be at the assignment level (outside chapters) or per-chapter, depending on size.

## Page type → layout default

| Page type | Default layout | Files array |
|---|---|---|
| Introduction | `1-panel` | `[]` |
| Objectives | `1-panel` | `[]` |
| Instructional (concept only) | `1-panel` | `[]` |
| Instructional (with code/workspace files) | `2-panels-tree` | `[ { "path": "<file>", "panel": 0, "action": "open" } ]` |
| Assessment | `1-panel` | `[]` |
| Conclusion | `1-panel` | `[]` |

## When to deviate from defaults

The defaults exist to prevent decision fatigue, not to enforce rigidity. Override when:
- The user provided their own structure — follow theirs.
- The topic is intrinsically asymmetric (e.g. "one big tutorial then ten exercises" — flatten the instructional bundle, expand the assessment side).
- The audience profile suggests it (e.g. expert audience needs less introduction; novice audience needs more scaffolding pages).
