import { tool } from '@opencode-ai/plugin';
import { createAssessmentHandler } from './create-assessment';
import { createPageHandler, createPageInputSchema } from './create-page';
import {
  validateGuideHandler,
  validateGuideInputSchema,
} from './validate-guide';

// ── create_page ──────────────────────────────────────────────────────────────

export const create_page = tool({
  description:
    'Stamp a Codio page JSON (with v4 UUID) and write the markdown body to .guides/content/. Returns { uuid, stem, jsonPath, mdPath }.',
  args: createPageInputSchema.shape,
  async execute(args) {
    return JSON.stringify(await createPageHandler(args));
  },
});

// ── create_assessment ────────────────────────────────────────────────────────
// createAssessmentInputSchema is a ZodDiscriminatedUnion which has no .shape,
// so we define an explicit ZodRawShape covering all variants and let the
// handler perform full discriminated-union validation internally.

export const create_assessment = tool({
  description:
    'Create a Codio assessment JSON of type multiple-choice, code-output-compare, or fill-in-the-blanks. Generates the taskId, writes to .guides/assessments/, returns { taskId, jsonPath, embedLine }.',
  args: {
    type: tool.schema
      .enum(['multiple-choice', 'code-output-compare', 'fill-in-the-blanks'])
      .describe('Assessment type'),
    workspace: tool.schema
      .string()
      .min(1)
      .describe('Absolute path to the Codio workspace root'),
    payload: tool.schema
      .unknown()
      .describe('Assessment payload object (type-specific fields)'),
  },
  async execute(args) {
    return JSON.stringify(await createAssessmentHandler(args));
  },
});

// ── validate_guide ───────────────────────────────────────────────────────────

export const validate_guide = tool({
  description:
    'Run structural validation on a Codio guide directory. Checks UUIDs, order arrays, assessment embed references, and taskId/filename consistency. Returns { findings[], passed }.',
  args: validateGuideInputSchema.shape,
  async execute(args) {
    return JSON.stringify(await validateGuideHandler(args));
  },
});

// ── aggregation ──────────────────────────────────────────────────────────────

export const tools = { create_page, create_assessment, validate_guide };
