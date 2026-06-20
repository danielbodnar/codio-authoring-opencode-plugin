---
name: reference-assessment-types
description: Payload field reference for multiple-choice, code-output-compare, fill-in-the-blanks, parsons-puzzle, llm-based-auto-rubric, and probeable-question-act assessments. Use when building any assessment payload.
---

# Assessment types

Five Codio assessment types are supported by the `assessment-author` subagent. All five share the same orchestration shape:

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

---

## Type: `parsons-puzzle`

Students drag-and-drop code blocks into the correct order. Supports indentation for Python. The `options` field is a structured object at input time; the tool serializes it as a JSON-encoded string in the output JSON (Codio expects a string there).

### Payload

```json
{
  "name": "Python Loop Structure",
  "instructions": "Arrange the code blocks to produce the correct output.",
  "initial": "for i in range(2, 11):\n    if i % 2 == 0:\n        print(i)\nfor i in range(2, 10):  #distractor\nif i % 2 == 1:  #distractor",
  "options": {
    "max_wrong_lines": 10,
    "python3": true,
    "lang": "en"
  },
  "grader": "1",
  "guidance": "The correct solution uses range(2, 11) to include 10...",
  "lo": "SWBAT correctly structure a for loop in Python",
  "blooms": "3",
  "points": 20
}
```

The tool fills: `taskId`, `metadata.tags` (prepends `Assessment Type: Parsons Puzzle`), all `options` defaults, and serializes `options` to a JSON string. `metadata.files` and `metadata.opened` are always empty arrays for Parsons puzzles.

### `options` fields (all optional, defaults shown)

| Field | Default | Description |
|---|---|---|
| `sortableId` | `"sortable"` | DOM id of the sortable answer area |
| `max_wrong_lines` | `10` | Maximum distractor lines shown |
| `exec_limit` | `2500` | Execution time limit (ms) |
| `can_indent` | `true` | Whether students can indent blocks |
| `x_indent` | `50` | Pixel width of one indent level |
| `lang` | `"en"` | UI language |
| `show_feedback` | `true` | Whether to show correctness feedback |
| `python3` | `true` | Python 3 mode |
| `trashId` | `"sortableTrash"` | DOM id of the trash/unused-blocks area |

### Optional payload fields

- `grader` — default `"1"`.
- `points` — default `20`.
- `max_attempts` — default `0` (unlimited).
- `use_maximum_score` — default `false`.
- `show_name` — default `true`.
- `show_guidance_after_attempts` — default `2`.

### Distractor design (Parsons)

- Place the correct solution lines first in `initial`, then append distractors each ending in `  #distractor`.
- Aim for **2–4 distractors** per puzzle — enough to require careful thinking without overwhelming.
- Choose distractors that reflect **real, common mistakes**: off-by-one in range bounds, wrong relational operator (`==` vs `!=`), wrong variable name, wrong indentation level.
- For Python puzzles, the indentation of each block in `initial` matters — the tool passes it verbatim to Codio's renderer, which uses it to determine the block's starting indent level.

---

## Type: `llm-based-auto-rubric`

An open-ended question graded by an LLM using a rubric. The grader receives the student's submission alongside the rubric items and a reference solution. All solution files go under `.guides/secure/` — never `.guides/content/` (which is student-visible).

### Payload

```json
{
  "name": "Test",
  "instructions": "Write a Python program that prints all even numbers from 2 to 10.",
  "files": ["loops.py"],
  "rubrics": [
    {
      "title": "Loop Structure and Syntax",
      "description": "Evaluates whether the student correctly implements loop structures with proper syntax including correct indentation, colons, and loop variable initialization.",
      "points": 1
    },
    {
      "title": "Loop Logic and Control Flow",
      "description": "Assesses the student's understanding of loop control flow including proper use of loop conditions, iteration variables, and logical flow.",
      "points": 1
    }
  ],
  "rubrics_requirements": "rubrics to test loops application",
  "solutions": [
    {
      "path": ".guides/secure/solution.py",
      "content": "for i in range(2, 11):\n    if i % 2 == 0:\n        print(i)\n"
    }
  ],
  "guidance": "The correct solution uses range(2, 11) inclusive...",
  "lo": "SWBAT use for loops with conditional logic",
  "blooms": "3",
  "points": 5
}
```

The tool fills: `taskId`, `metadata.tags` (always empty — no auto-tag for this type), `metadata.files` (the `files` array), `metadata.opened` (one `{type: "file", panelNumber: 0, content: path}` per file), auto-generated string `id` values for each rubric item (`"1"`, `"2"`, ...). The tool also writes each solution to its `path` relative to the workspace, using the same no-overwrite atomic pattern as code-output-compare starter files.

### `metadata.opened` key

Note: auto-rubric uses `panelNumber` (not `panel`) in the opened entries.

### Optional payload fields

- `files` — paths opened in the student's panel. Default `[]`.
- `rubrics_requirements` — free-text requirements context for the LLM grader. Default `""`.
- `solutions` — reference solutions written to `.guides/secure/`. Default `[]`.
- `points` — default `5`.
- `partial_points` — default `true`.
- `max_attempts` — default `0` (unlimited).
- `show_name` — default `false`.
- `show_guidance_after_attempts` — default `2`.

### Rubric item authoring

- Write **3–5 rubric items** per question, each scoped to one observable dimension.
- Good dimensions: syntax correctness, algorithmic logic, boundary/edge case handling, output format, code style/readability.
- `title` — short label (4–8 words). The LLM grader sees this.
- `description` — concrete grading criteria written for the LLM (not the student). Be specific: "checks whether the loop uses `range(2, 11)` or equivalent to include 10" beats "correct loop bounds."
- Each rubric item's `points` typically equals `total_points / rubric_count` (integer division). All items summing to `points` is the convention.

### Solution path discipline

- All solutions: `.guides/secure/<filename>` — hidden from students.
- Never: `.guides/content/<anything>` — student-visible.
- The tool writes the file only if it does not already exist (safe to re-run).

---

## `probeable-question-act` — Probeable Question (Advanced Code Test)

A probeable question combines a guide page with custom buttons and an Advanced Code Test assessment. Students first "probe" the reference solution with their own inputs to discover edge cases, then implement the function themselves.

### What the tool creates

Calling `create_assessment` with `type: 'probeable-question-act'` writes four files and returns an extended result:

| File | Location | Visible to students? |
|---|---|---|
| Assessment JSON | `.guides/assessments/test-XXXXXXXXXX.json` | No |
| Student file | `code/functions/probeable_{functionName}.py` | Yes |
| Probe script | `.guides/probeable_questions/probe_{functionName}.py` | Yes (by design) |
| Unit test file | `.guides/secure/unit_tests/probeable_questions/{functionName}_test.py` | No |

The probe script is intentionally student-visible — students click a button to run it with their probe inputs.

### Payload fields

```
functionName             string   Python function name (snake_case), used as the file stem
functionSignature        string   Full def line with type hints, e.g. "def min_index(int_list: list[int]) -> int:"
problemStatement         string   Narrative description for the guide page. Must be intentionally vague — omit edge cases and boundary conditions so students must use the probe to discover them.
inputVariable            string   Variable students modify to probe, e.g. "int_list"
inputVariableAnnotation  string   Python type annotation, e.g. "list[int]"
defaultInputValue        string   Default value shown in student file, e.g. "[1, 2, 3]"
referenceSolution        string   Complete working function definition (def line + body)
unitTests                string   Full Python unittest file content
name?                    string   Display name (defaults to functionName)
points?                  number   Default 20
maxAttemptsCount?        number   Default 0 (unlimited)
timeoutSeconds?          number   Default 40
guidance?                string   Default ""
lo?                      string   Learning objective
blooms?                  string   Bloom's level
```

### Assessment JSON fixed fields

The tool writes these fields with fixed values — do not override:

```
"instructions": "**Submit your work for evaluation**"
"command": "python3 .guides/secure/unit_tests/probeable_questions/{functionName}_test.py"
```

The `command` runs the unit test file directly via `python3` (not `pytest`, not `-m unittest`). The overall runner still wraps execution through `python /usr/share/codio/assessments/assessments.py` — the `command` here is the path passed to that runner's `codeEnvConfig`.

### Extended return value

```
taskId              string   e.g. "test-1234567890"
jsonPath            string   Absolute path to written assessment JSON
embedLine           string   '{Check It!|assessment}(test-XXXXXXXXXX)'
studentFilePath     string   'code/functions/probeable_{functionName}.py'
probeScriptPath     string   '.guides/probeable_questions/probe_{functionName}.py'
unitTestPath        string   '.guides/secure/unit_tests/probeable_questions/{functionName}_test.py'
probeButtonCommand  string   'python3 .guides/probeable_questions/probe_{functionName}.py'
runButtonCommand    string   'python3 code/functions/probeable_{functionName}.py'
suggestedPageMarkdown string  Complete guide page markdown — pass to @page-author as body_brief
```

### Orchestrator workflow

```
@assessment-author → payload
  ↓
create_assessment(type: probeable-question-act) → { taskId, embedLine, suggestedPageMarkdown, ... }
  ↓
@page-author (draft mode, body_brief = suggestedPageMarkdown) → markdownBody
  ↓
create_page (layout: 2-panels-tree, files: [studentFilePath]) → page JSON + MD
```

### Guide page structure

The `suggestedPageMarkdown` returned by the tool follows this template — pass it as-is or refine via `@page-author`:

```
{problemStatement}

#### Probing the solution to find edge cases

Modify {inputVariable} values to check the expected return value and discover edge cases.

|||warning
## `{functionName}` code
Probing will run the code in the editor. Syntax errors in your file will prevent probing.
Pro-tip: Leave only `pass` in the `{functionName}` function while probing.
|||

{Probe Solution}(python3 .guides/probeable_questions/probe_{functionName}.py)


## Complete the function

{Run it !}(python3 code/functions/probeable_{functionName}.py)

{Check It!|assessment}(test-XXXXXXXXXX)
```

### Unit Test Import Rule

**Never use `from code.functions.probeable_{functionName} import ...`** in the `unitTests` string. Python's built-in `code` module shadows the `code/` directory, causing a `ModuleNotFoundError: No module named 'code.functions'` at runtime.

Always use a `sys.path` injection instead:

```python
import sys
import unittest
sys.path.insert(0, '/home/codio/workspace/code/functions')
from probeable_{functionName} import {functionName}
```

This pattern must appear at the top of every `unitTests` string, before any test class definition.


### File naming

Files are named by `functionName` (no sequential exercise numbers). If a student or probe file with the same `functionName` already exists, the tool throws a collision error — choose a unique function name per question.

