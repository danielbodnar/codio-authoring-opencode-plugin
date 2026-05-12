---
name: reference-assessment-types
description: Payload field reference for multiple-choice, code-output-compare (Standard Code Test), and fill-in-the-blanks assessments. Use when building any assessment payload.
---

# Assessment types

Three Codio assessment types are supported by the `assessment-author` subagent. All three share the same orchestration shape:

1. The agent produces a **payload** (only the creative parts — name, instructions, answer content, test cases, etc.).
2. The orchestrator pipes the payload to the `create_assessment` tool (handled by the `create_assessment` tool), which stamps it into the canonical template, generates the taskId, writes `<workspace>/.guides/assessments/<taskId>.json`, and (for code tests) writes the starter file. The tool prints the full taskId.
3. The orchestrator splices an embed line into the parent page's markdown:

   ```
   {<short label> |assessment}(<taskId>)
   ```

TaskId convention is uniform: `<type>-<10-digit-numeric>` (no leading zero). The tool generates this — never hand-author taskIds.

---

## Tool invocation

Assessment files are created by the `create_assessment` tool. Pass the payload as structured arguments. The tool exits non-zero on payload errors (missing required fields, malformed JSON, missing `.guides/` directory, MCQ without a correct answer, FITB without `<<<blank>>>` markers).

---

## Type: `multiple-choice`

Single-correct multiple-choice with four options (one correct, three plausible distractors). MCQ pedagogy lives in [`mcq-quality.md`](mcq-quality.md) — read it before authoring.

### Payload

```json
{
  "name": "Question display name",
  "instructions": "Question text shown to the student.",
  "answers": [
    { "answer": "Correct answer text",  "correct": true  },
    { "answer": "Distractor 1" },
    { "answer": "Distractor 2" },
    { "answer": "Distractor 3" }
  ],
  "guidance": "One sentence why correct, plus one sentence per distractor on the misconception.",
  "lo": "SWBAT ...",
  "blooms": "2",
  "tags": []
}
```

The tool fills: `_id` UUIDs per answer, `taskId`, `metadata.tags` (prepends `Assessment Type: Multiple Choice`), all schema defaults (`isRandomized: true`, `points: 20`, etc.).

### Optional payload fields

- `multiple_response` — `true` if more than one answer is correct. Default `false`.
- `randomize` — answer-order shuffle. Default `true`.
- `points` — default `20`.
- `max_attempts` — default `1`.

---

## Type: `code-output-compare` (Standard Code Test)

Runs student code with one or more test cases (stdin / argv / expected stdout). Requires a workspace file the student edits in the left panel of a 2-panel layout.

**Layout requirement:** the parent page must be `2-panels-tree` (or another 2-panel layout) with the starter file opened in panel 0. The orchestrator switches the page layout if it isn't already correct, then calls this tool.

### Payload

```json
{
  "name": "Short test name",
  "instructions": "Submit your code when ready",
  "command": "python3 code/path/to/student-file.py",
  "guidance": "Markdown-formatted explanation, may include a worked solution in a fenced block.",
  "lo": "SWBAT ...",
  "blooms": "3",

  "starter_file_path": "code/path/to/student-file.py",
  "starter_file_content": "# DO NOT ALTER THIS CODE\n<scaffolding>\n\n# Write your code here\n",

  "test_cases": [
    { "arguments": "1,2,3*4,5,6",  "input": "", "output": "21", "feedback": "" },
    { "arguments": "10,20*30,40", "input": "", "output": "100", "feedback": "" }
  ],

  "tags": [
    { "name": "Programming Language", "value": "Python" },
    { "name": "Category",             "value": "Inheritance" },
    { "name": "Content",              "value": "Extending the parent class" }
  ]
}
```

Tool fills: `taskId`, `metadata.files` and `metadata.opened` from `starter_file_path`, `Assessment Type: Standard Code Test` tag, and option defaults (see below). Writes `starter_file_content` to `<workspace>/<starter_file_path>` **only if the file does not already exist** — so re-running on an existing exercise won't overwrite student work.

### Authoring the starter file

The starter file is the scaffolding students extend. It typically has three parts:

1. A `# DO NOT ALTER THIS CODE` block with provided helpers, parsing logic, or parent classes.
2. A blank section with a `# Write your code here` marker.
3. (Optional) Print/output statements that produce the test-case outputs.

Make starter and test cases coherent: the test arguments must reach the student's code through the existing scaffolding, and the expected outputs must be reachable from a correct student solution.

### Test-case design

- **3 cases minimum, 5 typical.** First case is "happy path", subsequent cases probe edges (empty input, large numbers, boundary conditions).
- `arguments` is the program's argv (single string; the student's code is responsible for parsing it).
- `input` is stdin (used when the program reads from stdin).
- `output` is the **exact stdout** expected. The default options (`ignoreWhitespaces`, `ignoreNewline`, `ignoreCase`, `matchSubstring` all `true`) make matching forgiving but not arbitrary.
- `feedback` is shown only if `show_feedback: true` on that case — usually leave empty.

### Optional payload fields

- `partial_points` — default `true`.
- `points` — default `20`.
- `one_time_test` — default `true`. Set `false` to allow re-submission.
- `pre_execute_command` — runs before `command`. Use for setup (e.g. installing a package). Default empty.
- `options` — overrides the default matching options:
  ```json
  "options": {
    "ignoreCase": true, "ignoreNewline": true, "ignoreWhitespaces": true,
    "matchSubstring": true, "timeout": 30
  }
  ```
- `show_expected_answer`, `show_guidance_after_response`, `show_name` — default `true`, `true`, `false`.

---

## Type: `fill-in-the-blanks`

Cloze-style questions. Students fill blanks (free text or pick from a distractor pool).

### Payload

```json
{
  "name": "Internal name",
  "instructions": "**Fill in the blanks below.**",
  "text": "* A <<<child>>> class inherits attributes from a parent class\n* The <<<super()>>> function calls the parent's method",
  "distractors": "sibling\nself\nbase",
  "guidance": "Explains the correct answer for each blank.",
  "lo": "SWBAT ...",
  "blooms": "",
  "tags": []
}
```

The `text` field uses `<<<answer>>>` to mark each blank. The tool parses these into the canonical `tokens.blank` array (the answers in order) and `tokens.text` array (alternating string segments and `0` placeholders) automatically — never hand-build the tokens object.

`distractors` is a newline-separated list of additional wrong-answer options shown in the distractor pool (Codio mixes them with the correct answers when rendering). One per line.

### Pedagogy

- **One concept per blank.** A blank should test a single fact or term, not a long phrase.
- **Cap at 6 blanks** per question. More than that and students lose track.
- **Distractors should be plausible siblings** of the correct answers — same grammatical category, same domain, common misconceptions.
- **Don't make blanks trivially copy-pasted from earlier sentences** in the same `text`.

### Optional payload fields

- `points` — default `20`.
- `max_attempts` — default `1`.
- `partial_points` — default `false`. Set `true` to score per-blank.
- `show_name`, `show_values` — default `true`, `true`.

---

## Embedding

After the tool returns the `<taskId>`, the orchestrator inserts one line into the target page's markdown:

```
{<short label> |assessment}(<taskId>)
```

When inserting more than one assessment into a page, group them under a single `## Check your understanding` heading (preceded by a blank line). Order them in increasing Bloom's level when the page covers a progression.

The orchestrator does the embedding — `assessment-author` only writes JSON.
