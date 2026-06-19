import { randomInt } from 'node:crypto';

export type AssessmentType =
  | 'multiple-choice'
  | 'code-output-compare'
  | 'fill-in-the-blanks'
  | 'parsons-puzzle'
  | 'llm-based-auto-rubric'
  | 'probeable-question-act';

export const ASSESSMENT_TYPES: AssessmentType[] = [
  'multiple-choice',
  'code-output-compare',
  'fill-in-the-blanks',
  'parsons-puzzle',
  'llm-based-auto-rubric',
  'probeable-question-act',
];

// Types whose taskId prefix differs from the type name.
// probeable-question-act uses Codio's native 'test' prefix.
const TASKID_PREFIX: Partial<Record<AssessmentType, string>> = {
  'probeable-question-act': 'test',
};

// Reverse map: taskId prefix → AssessmentType (for types with custom prefixes).
const PREFIX_TO_TYPE: Partial<Record<string, AssessmentType>> = {
  test: 'probeable-question-act',
};

// All unique taskId prefixes (type name or custom override).
const ALL_PREFIXES = [...new Set(ASSESSMENT_TYPES.map((t) => TASKID_PREFIX[t] ?? t))];

const TASKID_RE = new RegExp(`^(${ALL_PREFIXES.join('|')})-[1-9][0-9]{9}$`);

// Type-agnostic regex used by the validator to detect any assessment embed in markdown.
export const ANY_TASKID_RE = new RegExp(
  `(?:${ALL_PREFIXES.join('|')})-[1-9][0-9]{9}`,
  'g',
);

export function generateTaskId(type: AssessmentType): string {
  const prefix = TASKID_PREFIX[type] ?? type;
  const first = randomInt(1, 10);
  const rest = randomInt(0, 1_000_000_000).toString().padStart(9, '0');
  return `${prefix}-${first}${rest}`;
}

export function isTaskId(value: string): boolean {
  return TASKID_RE.test(value);
}

export function parseTaskIdType(value: string): AssessmentType | null {
  const m = value.match(/^([a-z-]+)-[1-9][0-9]{9}$/);
  if (!m) return null;
  const prefix = m[1] ?? '';
  if (PREFIX_TO_TYPE[prefix]) return PREFIX_TO_TYPE[prefix]!;
  const candidate = prefix as AssessmentType;
  return ASSESSMENT_TYPES.includes(candidate) ? candidate : null;
}
