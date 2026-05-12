---
name: reference-mcq-quality
description: MCQ pedagogy and distractor quality rules. Use when authoring multiple-choice questions or reviewing them.
---

# MCQ pedagogy and distractor quality

This reference is loaded by `assessment-author` (when authoring multiple-choice questions) and `validator`. It defines what makes a Codio MCQ a *good* MCQ — not just well-formatted JSON.

## Question stem

- Tests understanding, not trivial wording recall. Avoid questions that can be answered by string-matching the most recent paragraph of the lesson.
- One clearly stated problem per question. No nested clauses, no multi-part questions joined by "and".
- Use positive phrasing. If you must use negation, capitalise the negation word ("Which is **NOT** an example of…") so students don't miss it.
- Match the cognitive level to the learning objective: recall ≠ apply ≠ analyse. If the LO is "apply X", the stem should require applying X, not naming X.

## Correct answer

- Exactly one correct answer (unless the user explicitly requested `multipleResponse: true`).
- Unambiguous — a domain expert reading the question with no other context picks the same answer every time.
- Not the longest option by a noticeable margin (a common test-taking heuristic exploits this).

## Distractors

- All distractors must be **plausibly wrong** — they reflect a real misconception a learner might hold, not a random nonsense option.
- Aim for one distractor per common misconception or error pattern relevant to the topic. If you can't think of three real misconceptions, the question may not be worth asking.
- Distractors should be roughly the same length and grammatical form as the correct answer.
- Avoid:
  - "All of the above" / "None of the above" unless there's a strong pedagogical reason.
  - Joke options or absurd distractors.
  - Distractors that are technically also correct under some interpretation.
  - Distractors that overlap (e.g. "between 1 and 10" and "between 5 and 8" — students who know the answer is 7 can't choose).

## Guidance text

- Always populate `guidance` when the topic supports it.
- Format: one sentence on why the correct answer is right, followed by one short sentence per distractor explaining the specific misconception it represents.
- Don't restate the question. Don't lecture. Treat it as a hint a tutor would whisper after the student commits an answer.

## Set-level rules (across all MCQs in an assignment)

- **Answer-position balance.** Authored correct-answer positions should be roughly uniform across A/B/C/D. With `isRandomized: true` Codio shuffles at runtime, but clustering at authoring time is still a code smell — usually a sign the author wrote correct answers first and distractors second.
- **Difficulty consistency.** Don't mix trivial recall with deep application questions in one assessment unless the user explicitly asked for a difficulty progression.
- **No content-leak across questions.** A later question's stem shouldn't give away an earlier question's answer.
- **No duplicates.** Two MCQs that test the same fact in slightly different words is a sign the assignment over-assesses one LO.

## Common failure modes (validator should flag these)

| Symptom | Why it's a problem |
|---|---|
| All distractors are obviously wrong | Question becomes a recall task with no thought required |
| Distractors of very different lengths | Correct answer becomes guessable by length |
| Two options say essentially the same thing | Confusing; one of them is wrong by definition |
| Question stem contains the answer (e.g. "What is the *primary* reason X happens, primarily?") | Trivially solvable |
| Negation buried in the middle of the stem | Students misread; failure becomes about reading, not knowledge |
| Same correct-answer position 4+ times in a row | Authoring laziness; student pattern-matching |
