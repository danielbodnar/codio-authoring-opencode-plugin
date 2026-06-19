import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { resolveCodioPaths } from '../utils/codio-paths';
import { type AssessmentType, generateTaskId } from '../utils/taskid';
import { generateUuidV4 } from '../utils/uuid';

const ASSESSMENT_TYPE_TAG: Record<AssessmentType, string | null> = {
  'multiple-choice': 'Multiple Choice',
  'code-output-compare': 'Standard Code Test',
  'fill-in-the-blanks': 'Fill in the Blanks',
  'parsons-puzzle': 'Parsons Puzzle',
  'llm-based-auto-rubric': null,
  'probeable-question-act': 'Advanced Code Test',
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
  const tagValue = ASSESSMENT_TYPE_TAG[type];
  if (tagValue !== null && !list.some((t) => t.name === 'Assessment Type')) {
    list.unshift({ name: 'Assessment Type', value: tagValue });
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
      .array(
        z.object({ answer: z.string(), correct: z.boolean().default(false) }),
      )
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

// ── Code Output Compare ─────────────────────────────────────────────────────

export const codeTestPayloadSchema = z.object({
  name: z.string().default(''),
  command: z.string().min(1),
  test_cases: z
    .array(
      z.object({
        input: z.string().default(''),
        output: z.string().default(''),
        arguments: z.string().default(''),
        feedback: z.string().default(''),
        show_feedback: z.boolean().default(false),
      }),
    )
    .default([]),
  starter_file_path: z.string().default(''),
  starter_file_content: z.string().optional(),
  options: z
    .object({
      ignoreCase: z.boolean().default(true),
      ignoreNewline: z.boolean().default(true),
      ignoreWhitespaces: z.boolean().default(true),
      matchSubstring: z.boolean().default(true),
      timeout: z.number().int().positive().default(30),
    })
    .default(() => ({
      ignoreCase: true,
      ignoreNewline: true,
      ignoreWhitespaces: true,
      matchSubstring: true,
      timeout: 30,
    })),
  pre_execute_command: z.string().default(''),
  one_time_test: z.boolean().default(true),
  partial_points: z.boolean().default(true),
  show_name: z.boolean().default(false),
  show_expected_answer: z.boolean().default(true),
  show_guidance_after_response: z.boolean().default(true),
  instructions: z.string().default('Submit your code when ready'),
  tags: z.array(tagSchema).optional(),
  blooms: z.string().default(''),
  lo: z.string().default(''),
  guidance: z.string().default(''),
  points: z.number().int().nonnegative().default(20),
});

export type CodeTestPayload = z.infer<typeof codeTestPayloadSchema>;

export interface CodeTestAssessmentJson {
  type: 'code-output-compare';
  taskId: string;
  source: Record<string, unknown>;
}

export function buildCodeTestAssessment(
  raw: unknown,
  taskId: string = generateTaskId('code-output-compare'),
): CodeTestAssessmentJson {
  const p = codeTestPayloadSchema.parse(raw);
  const files = p.starter_file_path ? [p.starter_file_path] : [];
  const opened = p.starter_file_path
    ? [{ content: p.starter_file_path, panelNumber: 0, type: 'file' }]
    : [];
  return {
    type: 'code-output-compare',
    taskId,
    source: {
      arePartialPointsAllowed: p.partial_points,
      bloomsObjectiveLevel: p.blooms,
      command: p.command,
      guidance: p.guidance,
      instructions: p.instructions,
      learningObjectives: p.lo,
      metadata: {
        files,
        opened,
        tags: ensureAssessmentTag(p.tags, 'code-output-compare'),
      },
      name: p.name,
      oneTimeTest: p.one_time_test,
      options: p.options,
      points: p.points,
      preExecuteCommand: p.pre_execute_command,
      sequence: p.test_cases.map((tc) => ({
        arguments: tc.arguments,
        feedback: tc.feedback,
        input: tc.input,
        output: tc.output,
        showFeedback: tc.show_feedback,
      })),
      showExpectedAnswer: p.show_expected_answer,
      showGuidanceAfterResponse: p.show_guidance_after_response,
      showName: p.show_name,
    },
  };
}

// ── Fill in the Blanks ──────────────────────────────────────────────────────

const FITB_BLANK_RE = /<<<(.+?)>>>/g;

export function parseFitbText(raw: string): {
  blank: string[];
  text: Array<string | 0>;
} {
  const blank: string[] = [];
  const text: Array<string | 0> = [];
  let pos = 0;
  for (const m of raw.matchAll(FITB_BLANK_RE)) {
    if (m.index !== undefined && m.index > pos) {
      text.push(raw.slice(pos, m.index));
    }
    text.push(0);
    blank.push(m[1]!);
    pos = (m.index ?? 0) + m[0].length;
  }
  if (pos < raw.length) text.push(raw.slice(pos));
  return { blank, text };
}

export const fitbPayloadSchema = z
  .object({
    name: z.string().default(''),
    instructions: z.string().min(1),
    text: z.string().min(1),
    show_name: z.boolean().default(true),
    show_values: z.boolean().default(true),
    distractors: z.string().default(''),
    tags: z.array(tagSchema).optional(),
    blooms: z.string().default(''),
    lo: z.string().default(''),
    guidance: z.string().default(''),
    max_attempts: z.number().int().positive().default(1),
    points: z.number().int().nonnegative().default(20),
    partial_points: z.boolean().default(false),
  })
  .refine((p) => /<<<.+?>>>/.test(p.text), {
    message:
      'fill-in-the-blanks text must contain at least one <<<answer>>> marker',
    path: ['text'],
  });

export type FitbPayload = z.infer<typeof fitbPayloadSchema>;

export interface FitbAssessmentJson {
  type: 'fill-in-the-blanks';
  taskId: string;
  source: Record<string, unknown>;
}

export function buildFitbAssessment(
  raw: unknown,
  taskId: string = generateTaskId('fill-in-the-blanks'),
): FitbAssessmentJson {
  const p = fitbPayloadSchema.parse(raw);
  const tokens = parseFitbText(p.text);
  return {
    type: 'fill-in-the-blanks',
    taskId,
    source: {
      name: p.name,
      showName: p.show_name,
      instructions: p.instructions,
      showValues: p.show_values,
      text: p.text,
      distractors: p.distractors,
      metadata: {
        tags: ensureAssessmentTag(p.tags, 'fill-in-the-blanks'),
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
      arePartialPointsAllowed: p.partial_points,
      useMaximumScore: false,
      tokens: { ...tokens, regexPositions: [] },
    },
  };
}

// ── Parsons Puzzle ──────────────────────────────────────────────────────────

export const parsonsOptionsSchema = z.object({
  sortableId: z.string().default('sortable'),
  max_wrong_lines: z.number().int().nonnegative().default(10),
  exec_limit: z.number().int().nonnegative().default(2500),
  can_indent: z.boolean().default(true),
  x_indent: z.number().int().nonnegative().default(50),
  lang: z.string().default('en'),
  show_feedback: z.boolean().default(true),
  python3: z.boolean().default(true),
  trashId: z.string().default('sortableTrash'),
});

export const parsonsPayloadSchema = z.object({
  name: z.string().optional(),
  instructions: z.string().min(1),
  initial: z.string().min(1),
  options: parsonsOptionsSchema.optional(),
  grader: z.string().default('1'),
  points: z.number().int().nonnegative().default(20),
  blooms: z.string().default(''),
  lo: z.string().default(''),
  guidance: z.string().default(''),
  max_attempts: z.number().int().nonnegative().default(0),
  use_maximum_score: z.boolean().default(false),
  tags: z.array(tagSchema).optional(),
  show_name: z.boolean().default(true),
  show_guidance_after_attempts: z.number().int().nonnegative().default(2),
});

export type ParsonsPayload = z.infer<typeof parsonsPayloadSchema>;

export interface ParsonsAssessmentJson {
  type: 'parsons-puzzle';
  taskId: string;
  source: {
    name: string;
    showName: boolean;
    instructions: string;
    initial: string;
    options: string;
    grader: string;
    metadata: { tags: MetadataTag[]; files: string[]; opened: unknown[] };
    bloomsObjectiveLevel: string;
    learningObjectives: string;
    guidance: string;
    showGuidanceAfterResponseOption: { type: string; passedFrom: number };
    maxAttemptsCount: number;
    points: number;
    useMaximumScore: boolean;
  };
}

export function buildParsonsAssessment(
  raw: unknown,
  taskId: string = generateTaskId('parsons-puzzle'),
): ParsonsAssessmentJson {
  const p = parsonsPayloadSchema.parse(raw);
  const opts = parsonsOptionsSchema.parse(p.options ?? {});
  return {
    type: 'parsons-puzzle',
    taskId,
    source: {
      name: p.name ?? taskId,
      showName: p.show_name,
      instructions: p.instructions,
      initial: p.initial,
      options: JSON.stringify(opts),
      grader: p.grader,
      metadata: {
        tags: ensureAssessmentTag(p.tags, 'parsons-puzzle'),
        files: [],
        opened: [],
      },
      bloomsObjectiveLevel: p.blooms,
      learningObjectives: p.lo,
      guidance: p.guidance,
      showGuidanceAfterResponseOption: {
        type: 'Attempts',
        passedFrom: p.show_guidance_after_attempts,
      },
      maxAttemptsCount: p.max_attempts,
      points: p.points,
      useMaximumScore: p.use_maximum_score,
    },
  };
}

// ── LLM-based Auto-rubric ───────────────────────────────────────────────────

export const llmAutoRubricRubricSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  points: z.number(),
});

export const llmAutoRubricSolutionSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
});

export const llmAutoRubricPayloadSchema = z.object({
  name: z.string().optional(),
  instructions: z.string().min(1),
  files: z.array(z.string()).default([]),
  rubrics: z.array(llmAutoRubricRubricSchema).min(1),
  rubrics_requirements: z.string().default(''),
  solutions: z.array(llmAutoRubricSolutionSchema).default([]),
  points: z.number().int().nonnegative().default(5),
  partial_points: z.boolean().default(true),
  blooms: z.string().default(''),
  lo: z.string().default(''),
  guidance: z.string().default(''),
  max_attempts: z.number().int().nonnegative().default(0),
  tags: z.array(tagSchema).optional(),
  show_name: z.boolean().default(false),
  show_guidance_after_attempts: z.number().int().nonnegative().default(2),
});

export type LlmAutoRubricPayload = z.infer<typeof llmAutoRubricPayloadSchema>;

export interface LlmAutoRubricAssessmentJson {
  type: 'llm-based-auto-rubric';
  taskId: string;
  source: {
    name: string;
    showName: boolean;
    instructions: string;
    metadata: {
      tags: MetadataTag[];
      files: string[];
      opened: Array<{ type: string; panelNumber: number; content: string }>;
    };
    bloomsObjectiveLevel: string;
    learningObjectives: string;
    guidance: string;
    showGuidanceAfterResponseOption: { type: string; passedFrom: number };
    maxAttemptsCount: number;
    points: number;
    arePartialPointsAllowed: boolean;
    rubrics: Array<{
      id: string;
      title: string;
      description: string;
      points: number;
    }>;
    rubricsRequirements: string;
    solutions: Array<{ path: string; content: string }>;
  };
}

export function buildLlmAutoRubricAssessment(
  raw: unknown,
  taskId: string = generateTaskId('llm-based-auto-rubric'),
): LlmAutoRubricAssessmentJson {
  const p = llmAutoRubricPayloadSchema.parse(raw);
  const opened = p.files.map((f) => ({
    type: 'file',
    panelNumber: 0,
    content: f,
  }));
  return {
    type: 'llm-based-auto-rubric',
    taskId,
    source: {
      name: p.name ?? taskId,
      showName: p.show_name,
      instructions: p.instructions,
      metadata: {
        tags: ensureAssessmentTag(p.tags, 'llm-based-auto-rubric'),
        files: p.files,
        opened,
      },
      bloomsObjectiveLevel: p.blooms,
      learningObjectives: p.lo,
      guidance: p.guidance,
      showGuidanceAfterResponseOption: {
        type: 'Attempts',
        passedFrom: p.show_guidance_after_attempts,
      },
      maxAttemptsCount: p.max_attempts,
      points: p.points,
      arePartialPointsAllowed: p.partial_points,
      rubrics: p.rubrics.map((r, i) => ({
        id: r.id ?? String(i + 1),
        title: r.title,
        description: r.description,
        points: r.points,
      })),
      rubricsRequirements: p.rubrics_requirements,
      solutions: p.solutions,
    },
  };
}

// ── Probeable Question (Advanced Code Test) ──────────────────────────────────

export const probeablePayloadSchema = z.object({
  functionName: z.string().min(1),
  functionSignature: z.string().min(1),
  problemStatement: z.string().min(1),
  inputVariable: z.string().min(1),
  inputVariableAnnotation: z.string().min(1),
  defaultInputValue: z.string().min(1),
  referenceSolution: z.string().min(1),
  unitTests: z.string().min(1),
  name: z.string().optional(),
  points: z.number().int().nonnegative().default(20),
  maxAttemptsCount: z.number().int().nonnegative().default(0),
  timeoutSeconds: z.number().int().positive().default(40),
  guidance: z.string().default(''),
  lo: z.string().default(''),
  blooms: z.string().default(''),
});

export type ProbeablePayload = z.infer<typeof probeablePayloadSchema>;

export interface ProbeableCreateResult {
  taskId: string;
  jsonPath: string;
  embedLine: string;
  studentFilePath: string;
  probeScriptPath: string;
  unitTestPath: string;
  probeButtonCommand: string;
  runButtonCommand: string;
  suggestedPageMarkdown: string;
}

function indentLines(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => (line.trim() ? pad + line : line))
    .join('\n');
}

function buildProbeableAssessment(
  raw: unknown,
  taskId: string,
  workspace: string,
): ProbeableCreateResult & { json: object; studentFileContent: string; probeScriptContent: string; unitTestContent: string } {
  const p = probeablePayloadSchema.parse(raw);
  const fn = p.functionName;

  // Relative paths (workspace-relative)
  const studentFilePath = `code/functions/probeable_${fn}.py`;
  const probeScriptPath = `.guides/probeable_questions/probe_${fn}.py`;
  const unitTestPath = `.guides/secure/unit_tests/probeable_questions/${fn}_test.py`;

  // Student file — has the input variable and function stub with freeze block
  const studentFileContent = [
    `# Probe ${fn}: Modify only the ${p.inputVariable} values to test edge cases`,
    ``,
    `${p.inputVariable}: ${p.inputVariableAnnotation} = ${p.defaultInputValue}`,
    ``,
    `${p.functionSignature}`,
    `  # Replace 'pass' with your solution`,
    `  pass`,
    ``,
    ``,
    ``,
    `# FREEZE CODE BEGIN`,
    `if __name__=="__main__":`,
    `  print(f"${p.inputVariable} = {${p.inputVariable}} , result = {${fn}(${p.inputVariable})}")`,
    `# FREEZE CODE END`,
  ].join('\n');

  // Probe script — embeds the reference solution inside check_import_and_probe
  const indentedSolution = indentLines(p.referenceSolution.trimEnd(), 4);
  const moduleName = `probeable_${fn}`;
  const logFile = `${workspace}/code/functions/probeable_${fn}_io_logs.txt`;
  const probeScriptContent = [
    `import sys`,
    `sys.path.append("${workspace}/code/functions/")`,
    ``,
    `class MissingVariableError(Exception):`,
    `  def __str__(self):`,
    `    return "Error: The required '${p.inputVariable}' variable is missing. Please declare '${p.inputVariable}' as a ${p.inputVariableAnnotation}."`,
    ``,
    ``,
    `def check_import_and_probe():`,
    `  try:`,
    `    from ${moduleName} import ${p.inputVariable}`,
    ``,
    `${indentedSolution}`,
    ``,
    `    if __name__ == "__main__":`,
    `      log_file = "${logFile}"`,
    `      result = ${fn}(${p.inputVariable})`,
    `      with open(log_file, "a") as f:`,
    `        f.write(f"${p.inputVariable} = {${p.inputVariable}} , result = {result}\\n")`,
    `      with open(log_file, "r") as f:`,
    `        for line in f.readlines():`,
    `          print(line)`,
    ``,
    `  except ImportError:`,
    `    raise MissingVariableError()`,
    `try:`,
    `  check_import_and_probe()`,
    `except MissingVariableError as e:`,
    `  print(e)`,
    `  sys.exit(1)`,
  ].join('\n');

  // Assessment JSON
  const codeEnvConfig = JSON.stringify({
    type: 'python',
    subtype: 'unittest',
    files: [unitTestPath],
    maxPoints: p.points,
    timeout: p.timeoutSeconds,
    executable: 'python3',
    pythonwd: '.guides/secure/unit_tests/probeable_questions',
    partialPoints: false,
  });

  const assessmentJson = {
    type: 'test',
    taskId,
    source: {
      name: p.name ?? fn,
      showName: false,
      instructions: '**Submit your work for evaluation**',
      command: 'python /usr/share/codio/assessments/assessments.py',
      codeEnvConfig,
      pythonPath: join(workspace, 'code', 'functions'),
      timeoutSeconds: p.timeoutSeconds,
      guidance: p.guidance,
      showGuidanceAfterResponseOption: { type: 'Never' },
      maxAttemptsCount: p.maxAttemptsCount,
      points: p.points,
      arePartialPointsAllowed: false,
      useMaximumScore: false,
      metadata: {
        tags: [{ name: 'Assessment Type', value: 'Advanced Code Test' }],
        files: [studentFilePath],
        opened: [{ type: 'file', panelNumber: 0, content: studentFilePath }],
      },
      bloomsObjectiveLevel: p.blooms,
      learningObjectives: p.lo,
    },
  };

  const probeButtonCommand = `python3 ${probeScriptPath}`;
  const runButtonCommand = `python3 ${studentFilePath}`;
  const embedLine = `{Check It!|assessment}(${taskId})`;

  // Suggested guide page markdown for the orchestrator to pass to @page-author
  const suggestedPageMarkdown = [
    `${p.problemStatement}`,
    ``,
    `#### Probing the solution to find edge cases`,
    ``,
    `You have the ability to 'probe' the solution. Modify the values in \`${p.inputVariable}\` to check the *expected* return value and discover edge cases. You will see the results of all your inputs.`,
    ``,
    `|||warning`,
    `## \`${fn}\` code`,
    ``,
    `Probing the solution will run the code in the editor. If the code in your file has syntax errors, probing will not work.`,
    ``,
    `Pro-tip: Leave only the \`pass\` keyword in the \`${fn}\` function while probing.`,
    `|||`,
    ``,
    `{Probe Solution}(${probeButtonCommand})`,
    ``,
    ``,
    `## Complete the function`,
    ``,
    `Now that you have probed the solution, write your code and complete the \`${fn}\` function.`,
    ``,
    `{Run it !}(${runButtonCommand})`,
    ``,
    `${embedLine}`,
  ].join('\n');

  return {
    taskId,
    jsonPath: '',  // replaced by caller after writing
    embedLine,
    studentFilePath,
    probeScriptPath,
    unitTestPath,
    probeButtonCommand,
    runButtonCommand,
    suggestedPageMarkdown,
    json: assessmentJson,
    studentFileContent,
    probeScriptContent,
    unitTestContent: p.unitTests,
  };
}

// ── Dispatcher ──────────────────────────────────────────────────────────────

export const createAssessmentInputSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('multiple-choice'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal('code-output-compare'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal('fill-in-the-blanks'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal('parsons-puzzle'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal('llm-based-auto-rubric'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal('probeable-question-act'),
    workspace: z.string().min(1),
    payload: z.unknown(),
  }),
]);

export type CreateAssessmentResult =
  | { taskId: string; jsonPath: string; embedLine: string }
  | ProbeableCreateResult;

export async function createAssessmentHandler(
  raw: unknown,
): Promise<CreateAssessmentResult> {
  const input = createAssessmentInputSchema.parse(
    typeof raw === 'string' ? JSON.parse(raw) : raw,
  );
  // LLMs sometimes JSON-stringify the payload field — normalise it here so
  // every branch can safely pass input.payload to its schema parser.
  const payload: unknown =
    typeof input.payload === 'string' ? JSON.parse(input.payload) : input.payload;
  const { assessments, workspace } = resolveCodioPaths({
    directory: input.workspace,
  });

  let json:
    | McqAssessmentJson
    | CodeTestAssessmentJson
    | FitbAssessmentJson
    | ParsonsAssessmentJson
    | LlmAutoRubricAssessmentJson;
  let name: string;
  let codeStarter: { path: string; content: string } | null = null;
  let llmSolutions: Array<{ path: string; content: string }> = [];

  if (input.type === 'multiple-choice') {
    const taskId = generateTaskId('multiple-choice');
    json = buildMcqAssessment(payload, taskId);
    name = json.source.name || taskId;
  } else if (input.type === 'code-output-compare') {
    const taskId = generateTaskId('code-output-compare');
    json = buildCodeTestAssessment(payload, taskId);
    name = (json.source.name as string) || taskId;
    const parsed = codeTestPayloadSchema.parse(payload);
    if (parsed.starter_file_path && parsed.starter_file_content !== undefined) {
      codeStarter = {
        path: parsed.starter_file_path,
        content: parsed.starter_file_content,
      };
    }
  } else if (input.type === 'fill-in-the-blanks') {
    const taskId = generateTaskId('fill-in-the-blanks');
    json = buildFitbAssessment(payload, taskId);
    name = (json.source.name as string) || taskId;
  } else if (input.type === 'parsons-puzzle') {
    const taskId = generateTaskId('parsons-puzzle');
    json = buildParsonsAssessment(payload, taskId);
    name = json.source.name || taskId;
  } else if (input.type === 'llm-based-auto-rubric') {
    const taskId = generateTaskId('llm-based-auto-rubric');
    json = buildLlmAutoRubricAssessment(payload, taskId);
    name = json.source.name || taskId;
    const parsed = llmAutoRubricPayloadSchema.parse(payload);
    llmSolutions = parsed.solutions;
  } else if (input.type === 'probeable-question-act') {
    const taskId = generateTaskId('probeable-question-act');
    const built = buildProbeableAssessment(payload, taskId, workspace);
    const jsonPath = join(assessments, `${taskId}.json`);
    // Atomic write of assessment JSON
    try {
      writeFileSync(jsonPath, `${JSON.stringify(built.json, null, 2)}\n`, { flag: 'wx' });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') throw new Error(`taskId collision at ${jsonPath}`);
      throw err;
    }
    // Student file (atomic — fails if functionName already used)
    const studentAbs = join(workspace, built.studentFilePath);
    mkdirSync(dirname(studentAbs), { recursive: true });
    writeFileSync(studentAbs, built.studentFileContent, { flag: 'wx' });
    // Probe script
    const probeAbs = join(workspace, built.probeScriptPath);
    mkdirSync(dirname(probeAbs), { recursive: true });
    writeFileSync(probeAbs, built.probeScriptContent, { flag: 'wx' });
    // Unit test file (in .guides/secure/ — hidden from students)
    const unitTestAbs = join(workspace, built.unitTestPath);
    mkdirSync(dirname(unitTestAbs), { recursive: true });
    writeFileSync(unitTestAbs, built.unitTestContent, { flag: 'wx' });
    return { ...built, jsonPath };
  } else {
    throw new Error(
      `unsupported assessment type: ${(input as { type: string }).type}`,
    );
  }

  const jsonPath = join(assessments, `${json.taskId}.json`);
  // Atomic write — flag 'wx' fails if file already exists (avoids taskId collision)
  try {
    writeFileSync(jsonPath, `${JSON.stringify(json, null, 2)}\n`, {
      flag: 'wx',
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`taskId collision at ${jsonPath}`);
    }
    throw err;
  }

  if (codeStarter) {
    const starterPath = join(workspace, codeStarter.path);
    if (!existsSync(starterPath)) {
      mkdirSync(dirname(starterPath), { recursive: true });
      writeFileSync(starterPath, codeStarter.content);
    }
  }

  for (const solution of llmSolutions) {
    const solPath = join(workspace, solution.path);
    if (!existsSync(solPath)) {
      mkdirSync(dirname(solPath), { recursive: true });
      writeFileSync(solPath, solution.content);
    }
  }

  return {
    taskId: json.taskId,
    jsonPath,
    embedLine: `{${name} |assessment}(${json.taskId})`,
  };
}
