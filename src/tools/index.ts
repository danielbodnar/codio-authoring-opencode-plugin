import { tool } from '@opencode-ai/plugin';
import { createAssessmentHandler } from './create-assessment';
import { createPageHandler, createPageInputSchema } from './create-page';
import { fetchCourseHandler, fetchCourseInputSchema } from './fetch-course';
import { publishCourseHandler, publishCourseInputSchema } from './publish-course';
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
    'Create a Codio assessment. Type options: multiple-choice, code-output-compare, fill-in-the-blanks, parsons-puzzle, llm-based-auto-rubric, probeable-question-act. Returns { taskId, jsonPath, embedLine } for standard types. For probeable-question-act also returns { studentFilePath, probeScriptPath, probeButtonCommand, runButtonCommand, suggestedPageMarkdown } and writes student file, probe script, and unit test file.',
  args: {
    type: tool.schema
      .enum(['multiple-choice', 'code-output-compare', 'fill-in-the-blanks', 'parsons-puzzle', 'llm-based-auto-rubric', 'probeable-question-act'])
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

// ── fetch_course ─────────────────────────────────────────────────────────────

export const fetch_course = tool({
  description:
    'Pull an existing Codio course from the platform into an AI-ready local project. Authenticates via CODIO_CLIENT_ID/SECRET env vars, downloads the course export, extracts assignment content, and writes course-manifest.json + course-content/. Returns { outputDir, manifestPath, moduleCount, assignmentCount }.',
  args: fetchCourseInputSchema.shape,
  async execute(args) {
    return JSON.stringify(await fetchCourseHandler(args));
  },
});

// ── publish_course ────────────────────────────────────────────────────────────

export const publish_course = tool({
  description:
    'Publish Codio course assignments to the platform. Reads course-manifest.json from manifestPath, creates missing courses/modules/assignments, and publishes each one. Skips unchanged assignments by content hash. Returns { published, created, unchanged, skipped }.',
  args: publishCourseInputSchema.shape,
  async execute(args) {
    return JSON.stringify(await publishCourseHandler(args));
  },
});

// ── aggregation ──────────────────────────────────────────────────────────────

// Annotated as Record<string, unknown> to avoid the inferred type referencing
// `zod` through @opencode-ai/plugin's transitive paths (TS2742 portability
// warning). The plugin host reads these at runtime by shape, not by static
// type, so the loose annotation is safe.
export const tools: Record<string, unknown> = {
  create_page,
  create_assessment,
  validate_guide,
  fetch_course,
  publish_course,
};
