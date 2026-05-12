import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { resolveCodioPaths } from '../utils/codio-paths';
import { generateTaskId, type AssessmentType } from '../utils/taskid';
import { generateUuidV4 } from '../utils/uuid';

const ASSESSMENT_TYPE_TAG: Record<AssessmentType, string> = {
  'multiple-choice': 'Multiple Choice',
  'code-output-compare': 'Standard Code Test',
  'fill-in-the-blanks': 'Fill in the Blanks',
};

interface MetadataTag {
  name: string;
  value: string;
}

function ensureAssessmentTag(
  tags: MetadataTag[] | undefined,
  type: AssessmentType,
): MetadataTag[] {
  const list = tags ? [...tags] : [];
  if (!list.some((t) => t.name === 'Assessment Type')) {
    list.unshift({ name: 'Assessment Type', value: ASSESSMENT_TYPE_TAG[type] });
  }
  return list;
}

const tagSchema = z.object({ name: z.string(), value: z.string() });

// ── MCQ ─────────────────────────────────────────────────────────────────────

export const mcqPayloadSchema = z
  .object({
    name: z.string().default(''),
    instructions: z.string().min(1),
    answers: z
      .array(z.object({ answer: z.string(), correct: z.boolean().default(false) }))
      .min(1),
    multiple_response: z.boolean().default(false),
    randomize: z.boolean().default(true),
    tags: z.array(tagSchema).optional(),
    blooms: z.string().default(''),
    lo: z.string().default(''),
    guidance: z.string().default(''),
    max_attempts: z.number().int().positive().default(1),
    points: z.number().int().nonnegative().default(20),
  })
  .refine((p) => p.answers.some((a) => a.correct), {
    message: 'multiple-choice payload must mark at least one correct answer',
    path: ['answers'],
  });

export type McqPayload = z.infer<typeof mcqPayloadSchema>;

export interface McqAssessmentJson {
  type: 'multiple-choice';
  taskId: string;
  source: {
    name: string;
    showName: boolean;
    instructions: string;
    multipleResponse: boolean;
    isRandomized: boolean;
    answers: Array<{ _id: string; correct: boolean; answer: string }>;
    metadata: { tags: MetadataTag[]; files: string[]; opened: unknown[] };
    bloomsObjectiveLevel: string;
    learningObjectives: string;
    guidance: string;
    showGuidanceAfterResponseOption: { type: string; passedFrom: number };
    maxAttemptsCount: number;
    showExpectedAnswerOption: { type: string };
    points: number;
    incorrectPoints: number;
    arePartialPointsAllowed: boolean;
    useMaximumScore: boolean;
  };
}

export function buildMcqAssessment(
  raw: unknown,
  taskId: string = generateTaskId('multiple-choice'),
): McqAssessmentJson {
  const p = mcqPayloadSchema.parse(raw);
  return {
    type: 'multiple-choice',
    taskId,
    source: {
      name: p.name,
      showName: true,
      instructions: p.instructions,
      multipleResponse: p.multiple_response,
      isRandomized: p.randomize,
      answers: p.answers.map((a) => ({
        _id: generateUuidV4(),
        correct: a.correct,
        answer: a.answer,
      })),
      metadata: {
        tags: ensureAssessmentTag(p.tags, 'multiple-choice'),
        files: [],
        opened: [],
      },
      bloomsObjectiveLevel: p.blooms,
      learningObjectives: p.lo,
      guidance: p.guidance,
      showGuidanceAfterResponseOption: { type: 'Attempts', passedFrom: 1 },
      maxAttemptsCount: p.max_attempts,
      showExpectedAnswerOption: { type: 'Always' },
      points: p.points,
      incorrectPoints: 0,
      arePartialPointsAllowed: false,
      useMaximumScore: false,
    },
  };
}

// ── Dispatcher ──────────────────────────────────────────────────────────────

export const createAssessmentInputSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('multiple-choice'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
  // Other branches added in subsequent tasks.
]);

export interface CreateAssessmentResult {
  taskId: string;
  jsonPath: string;
  embedLine: string;
}

export async function createAssessmentHandler(
  raw: unknown,
): Promise<CreateAssessmentResult> {
  const input = createAssessmentInputSchema.parse(raw);
  const { assessments } = resolveCodioPaths({ directory: input.workspace });

  let json: McqAssessmentJson;
  let name: string;
  if (input.type === 'multiple-choice') {
    const taskId = generateTaskId('multiple-choice');
    json = buildMcqAssessment(input.payload, taskId);
    name = json.source.name || taskId;
  } else {
    throw new Error(`unsupported assessment type: ${(input as { type: string }).type}`);
  }

  const jsonPath = join(assessments, `${json.taskId}.json`);
  // Atomic write — flag 'wx' fails if file already exists (avoids taskId collision)
  try {
    writeFileSync(jsonPath, `${JSON.stringify(json, null, 2)}\n`, { flag: 'wx' });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`taskId collision at ${jsonPath}`);
    }
    throw err;
  }

  return {
    taskId: json.taskId,
    jsonPath,
    embedLine: `{${name} |assessment}(${json.taskId})`,
  };
}
