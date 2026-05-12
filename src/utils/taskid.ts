import { randomInt } from 'node:crypto';

export type AssessmentType =
  | 'multiple-choice'
  | 'code-output-compare'
  | 'fill-in-the-blanks'
  | 'parsons-puzzle'
  | 'llm-based-auto-rubric';

export const ASSESSMENT_TYPES: AssessmentType[] = [
  'multiple-choice',
  'code-output-compare',
  'fill-in-the-blanks',
  'parsons-puzzle',
  'llm-based-auto-rubric',
];

const TASKID_RE = new RegExp(`^(${ASSESSMENT_TYPES.join('|')})-[1-9][0-9]{9}$`);

// Type-agnostic regex used by validator to detect *any* type prefix.
// Updating ASSESSMENT_TYPES extends both generators and detection.
export const ANY_TASKID_RE = new RegExp(
  `(?:${ASSESSMENT_TYPES.join('|')})-[1-9][0-9]{9}`,
  'g',
);

export function generateTaskId(type: AssessmentType): string {
  const first = randomInt(1, 10);
  const rest = randomInt(0, 1_000_000_000).toString().padStart(9, '0');
  return `${type}-${first}${rest}`;
}

export function isTaskId(value: string): boolean {
  return TASKID_RE.test(value);
}

export function parseTaskIdType(value: string): AssessmentType | null {
  const m = value.match(/^([a-z-]+)-[1-9][0-9]{9}$/);
  if (!m) return null;
  const candidate = m[1] as AssessmentType;
  return ASSESSMENT_TYPES.includes(candidate) ? candidate : null;
}
