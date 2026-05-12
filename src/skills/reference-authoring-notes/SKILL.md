---
name: reference-authoring-notes
description: Codio guide JSON schemas, markdown conventions, button syntax, callout block types, folder layout. Use when authoring or validating page JSON or markdown.
---

# Codio authoring notes

## Purpose
Use this reference when generating Codio guide assignments to produce output that matches Codio's import format exactly.

---

## Folder structure

All guide files live under `.guides/`:

```
.guides/
├── content/        # index.json (root config) + page/section/chapter files and folders
├── assessments/    # one JSON file per assessment
├── img/            # image assets (referenced as .guides/img/filename.png)
└── secure/         # files hidden from students
```

Workspace files (source code, data files, etc.) live outside `.guides/` in normal project directories.

---

## Root configuration: `.guides/content/index.json`

```json
{
  "title": "Assignment Title",
  "theme": "light",
  "order": ["page-stem-xxxx", "chapter-folder-xxxx"],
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

The `order` array lists stems (for pages) or folder names (for sections/chapters) in reading sequence.

---

## Page files

Each page is a pair of files with the same stem, e.g. `intro-to-loops-a1b2`:

- `.guides/content/intro-to-loops-a1b2.json` — metadata
- `.guides/content/intro-to-loops-a1b2.md` — markdown content

### Page JSON

```json
{
  "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "title": "Page Title",
  "type": "page",
  "contentType": "markdown",
  "layout": "1-panel",
  "files": [],
  "teacherOnly": false,
  "learningObjectives": ""
}
```

**Layout options:** `1-panel`, `2-panels-tree`, `3-cell`, `3-columns-guides-left`, `4-cell`

Use `2-panels-tree` when the page interacts with workspace files; `1-panel` for conceptual/text-only pages.

### Files array

Controls which files and terminals open when the student lands on the page:

```json
"files": [
  { "path": "solution.py", "panel": 0, "action": "open" }
]
```

Special path values: `#tabs` targets the open editor group; `#terminal:` opens a terminal. Panel indices: 0–3.

---

## Sections and chapters

Sections and chapters are optional containers. Each lives in its own subfolder with an `index.json`:

**`.guides/content/chapter-intro-xxxx/index.json`**

```json
{
  "id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "title": "Chapter Title",
  "type": "chapter",
  "order": ["page-stem-xxxx", "page-stem-yyyy"],
  "files": [],
  "layout": "1-panel",
  "teacherOnly": false,
  "closeTerminalSession": false,
  "learningObjectives": ""
}
```

Use `"type": "section"` for a lower-level grouping or `"type": "chapter"` for a top-level grouping. Containers do not need their own markdown unless they display content directly.

---

## Multiple-choice assessment JSON

**File location:** `.guides/assessments/multiple-choice-<10-digit-number>.json`

```json
{
  "type": "multiple-choice",
  "taskId": "multiple-choice-1234567890",
  "source": {
    "name": "Question display name",
    "showName": true,
    "instructions": "Question text shown to the student.",
    "multipleResponse": false,
    "isRandomized": true,
    "answers": [
      { "_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "correct": true,  "answer": "Correct answer text" },
      { "_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "correct": false, "answer": "Distractor 1" },
      { "_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "correct": false, "answer": "Distractor 2" },
      { "_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "correct": false, "answer": "Distractor 3" }
    ],
    "metadata": {
      "tags": [{ "name": "Assessment Type", "value": "Multiple Choice" }],
      "files": [],
      "opened": []
    },
    "bloomsObjectiveLevel": "",
    "learningObjectives": "",
    "guidance": "",
    "showGuidanceAfterResponseOption": { "type": "Attempts", "passedFrom": 1 },
    "maxAttemptsCount": 1,
    "showExpectedAnswerOption": { "type": "Always" },
    "points": 20,
    "incorrectPoints": 0,
    "arePartialPointsAllowed": false,
    "useMaximumScore": false
  }
}
```

**Embed the assessment in a page's markdown:**

```
{Question Label |assessment}(multiple-choice-1234567890)
```

### Field reference

| Field | Options |
|---|---|
| `multipleResponse` | `false` = single correct answer, `true` = multiple correct |
| `isRandomized` | `true` to shuffle answer order (default) |
| `showGuidanceAfterResponseOption.type` | `"Attempts"`, `"Score"`, `"Always"`, `"Never"`, `"WhenGradesReleased"` |
| `showExpectedAnswerOption.type` | `"Always"`, `"Never"`, `"WhenGradesReleased"` |
| `maxAttemptsCount` | `0` = unlimited, `1`, `9`, or any integer |
| `points` | `0`, `20`, `50`, or custom integer |
| `bloomsObjectiveLevel` | `""`, `"1"`, `"2"` |

---

## Custom buttons (process launch only — no section buttons)

Embed directly in page markdown. Three variants:

```
{Button Label}(command arg1 arg2)
{Button Label | terminal}(command)
{Button Label | background}(command)
```

- **Default:** runs the command and shows output inline within the guide panel.
- **`| terminal`:** opens a terminal window — required when the program reads standard input.
- **`| background`:** launches the command asynchronously without blocking the guide.

Examples:

```
{Run Code}(python3 solution.py)
{Compile & Run | terminal}(javac Main.java && java Main)
{Run Tests}(bash run_tests.sh)
```

Do not add section buttons. Only add process-launch buttons when the assignment includes runnable code or commands that materially support the learning activity.

---

## Markdown styles

### Headings

```
# Heading 1
## Heading 2
### Heading 3
```

### Emphasis

```
**bold**   *italic*
```

### Lists

```
- Bullet item
- Another item
  - Nested (2-space indent)

1. Numbered item
1. Auto-increments
```

### Code

Fenced block with language label:

    ```python
    def greet(name):
        return f"Hello, {name}"
    ```

Suppress copy button:

    ```python `-hide-clipboard`
    # students cannot copy this block
    ```

Inline: `` `variable_name` ``

### Math

Block (LaTeX):

    ```math
    F = G \frac{m_1 m_2}{r^2}
    ```

Inline: `$a \ne 0$`

Multi-line: `$$...$$`

### Callout blocks

```
|||info
# Title
Content here

|||

|||important
Content here

|||

|||warning
Content here

|||
```

Supported types: `important`, `info`, `warning`, `topic`, `definition`, `challenge`, `guidance`, `debugging`.

### Collapsible content

```html
<details>
<summary>Click to expand</summary>

Hidden content here.

</details>
```

---

## File output rules

- All guide files are written directly into the live Codio workspace under `.guides/content/` and `.guides/assessments/`.
- Filenames, folder names, and stems must be consistent across `index.json` order arrays and paired files.
- When revising an existing assignment, preserve structure unless the requested change requires reorganisation.
- This tooling itself lives in `.guides/secure/` and never appears in student-visible output.
