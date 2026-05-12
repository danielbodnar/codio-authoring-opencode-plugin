import { describe, expect, test } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isTaskId } from '../utils/taskid';
import {
  buildMcqAssessment,
  createAssessmentHandler,
} from './create-assessment';

function makeWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'codio-create-assessment-'));
  mkdirSync(join(dir, '.guides', 'assessments'), { recursive: true });
  return dir;
}

describe('buildMcqAssessment', () => {
  test('stamps a valid taskId and shape', () => {
    const json = buildMcqAssessment({
      instructions: 'Pick the right one',
      answers: [
        { answer: 'right', correct: true },
        { answer: 'wrong', correct: false },
      ],
    });
    expect(json.type).toBe('multiple-choice');
    expect(isTaskId(json.taskId)).toBe(true);
    expect(json.taskId.startsWith('multiple-choice-')).toBe(true);
    expect(json.source.answers).toHaveLength(2);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    expect(json.source.answers[0]!._id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('defaults points to 20 and max_attempts to 1', () => {
    const json = buildMcqAssessment({
      instructions: 'x',
      answers: [{ answer: 'a', correct: true }],
    });
    expect(json.source.points).toBe(20);
    expect(json.source.maxAttemptsCount).toBe(1);
  });

  test('respects user overrides', () => {
    const json = buildMcqAssessment({
      instructions: 'x',
      answers: [{ answer: 'a', correct: true }],
      points: 5,
      max_attempts: 3,
      multiple_response: true,
    });
    expect(json.source.points).toBe(5);
    expect(json.source.maxAttemptsCount).toBe(3);
    expect(json.source.multipleResponse).toBe(true);
  });
});

describe('createAssessmentHandler — mcq', () => {
  test('writes a file with taskId-matching filename and returns embedLine', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'multiple-choice',
        workspace: ws,
        payload: {
          name: 'Q1',
          instructions: 'Pick',
          answers: [
            { answer: 'a', correct: true },
            { answer: 'b', correct: false },
          ],
        },
      });
      expect(isTaskId(result.taskId)).toBe(true);
      expect(result.jsonPath.endsWith(`${result.taskId}.json`)).toBe(true);
      expect(existsSync(result.jsonPath)).toBe(true);
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.taskId).toBe(result.taskId);
      expect(result.embedLine).toBe(`{Q1 |assessment}(${result.taskId})`);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('rejects MCQ with no correct answer', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createAssessmentHandler({
          type: 'multiple-choice',
          workspace: ws,
          payload: {
            instructions: 'x',
            answers: [{ answer: 'a', correct: false }],
          },
        }),
      ).rejects.toThrow(/at least one correct/);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('rejects empty answers array', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createAssessmentHandler({
          type: 'multiple-choice',
          workspace: ws,
          payload: { instructions: 'x', answers: [] },
        }),
      ).rejects.toThrow();
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});

describe('createAssessmentHandler — fill-in-the-blanks', () => {
  test('parses <<<...>>> markers into tokens', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'fill-in-the-blanks',
        workspace: ws,
        payload: {
          instructions: 'Fill it in',
          text: 'The capital of France is <<<Paris>>> and <<<EU>>>.',
        },
      });
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.source.tokens.blank).toEqual(['Paris', 'EU']);
      expect(parsed.source.tokens.text).toEqual([
        'The capital of France is ',
        0,
        ' and ',
        0,
        '.',
      ]);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('rejects text with no markers', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createAssessmentHandler({
          type: 'fill-in-the-blanks',
          workspace: ws,
          payload: { instructions: 'x', text: 'no blanks here' },
        }),
      ).rejects.toThrow(/<<<answer>>>/);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});

describe('createAssessmentHandler — code-output-compare', () => {
  test('writes assessment JSON with sequence and starter file', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'code-output-compare',
        workspace: ws,
        payload: {
          name: 'Q2',
          command: 'python solution.py',
          test_cases: [
            { input: '1\n', output: '1\n' },
            { input: '2\n', output: '4\n' },
          ],
          starter_file_path: 'solution.py',
          starter_file_content: '# write your solution here\n',
        },
      });
      expect(result.taskId.startsWith('code-output-compare-')).toBe(true);
      expect(existsSync(result.jsonPath)).toBe(true);
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.source.sequence).toHaveLength(2);
      expect(parsed.source.command).toBe('python solution.py');
      expect(parsed.source.metadata.files).toEqual(['solution.py']);
      expect(readFileSync(join(ws, 'solution.py'), 'utf8')).toContain(
        'write your solution',
      );
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('does not overwrite existing starter file', async () => {
    const ws = makeWorkspace();
    try {
      const starter = join(ws, 'solution.py');
      writeFileSync(starter, 'EXISTING\n');
      await createAssessmentHandler({
        type: 'code-output-compare',
        workspace: ws,
        payload: {
          command: 'python solution.py',
          test_cases: [{ input: '', output: '' }],
          starter_file_path: 'solution.py',
          starter_file_content: 'NEW\n',
        },
      });
      expect(readFileSync(starter, 'utf8')).toBe('EXISTING\n');
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('rejects payload missing command', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createAssessmentHandler({
          type: 'code-output-compare',
          workspace: ws,
          payload: { test_cases: [{ input: '', output: '' }] },
        }),
      ).rejects.toThrow();
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});

describe('createAssessmentHandler — parsons-puzzle', () => {
  test('stamps taskId and stringifies options', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'parsons-puzzle',
        workspace: ws,
        payload: {
          name: 'Loop puzzle',
          instructions: 'Arrange the blocks',
          initial:
            'for i in range(2, 11):\n    if i % 2 == 0:\n        print(i)',
        },
      });
      expect(result.taskId.startsWith('parsons-puzzle-')).toBe(true);
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.type).toBe('parsons-puzzle');
      expect(typeof parsed.source.options).toBe('string');
      const opts = JSON.parse(parsed.source.options);
      expect(opts.sortableId).toBe('sortable');
      expect(opts.python3).toBe(true);
      expect(parsed.source.metadata.tags).toEqual([
        { name: 'Assessment Type', value: 'Parsons Puzzle' },
      ]);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('rejects payload missing initial', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createAssessmentHandler({
          type: 'parsons-puzzle',
          workspace: ws,
          payload: { instructions: 'x' },
        }),
      ).rejects.toThrow();
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('respects user-provided options overrides', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'parsons-puzzle',
        workspace: ws,
        payload: {
          instructions: 'x',
          initial: 'a\nb',
          options: { max_wrong_lines: 5, python3: false, lang: 'fr' },
        },
      });
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      const opts = JSON.parse(parsed.source.options);
      expect(opts.max_wrong_lines).toBe(5);
      expect(opts.python3).toBe(false);
      expect(opts.lang).toBe('fr');
      expect(opts.sortableId).toBe('sortable'); // default preserved
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});

describe('createAssessmentHandler — llm-based-auto-rubric', () => {
  test('builds rubrics with auto-assigned string ids and writes solution files', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'llm-based-auto-rubric',
        workspace: ws,
        payload: {
          name: 'Test',
          instructions: 'Question text',
          rubrics: [
            { title: 'A', description: 'desc A', points: 1 },
            { title: 'B', description: 'desc B', points: 2 },
          ],
          solutions: [
            { path: '.guides/secure/solution.py', content: 'print(1)\n' },
          ],
        },
      });
      expect(result.taskId.startsWith('llm-based-auto-rubric-')).toBe(true);
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.source.rubrics).toHaveLength(2);
      expect(parsed.source.rubrics[0].id).toBe('1');
      expect(parsed.source.rubrics[1].id).toBe('2');
      expect(parsed.source.metadata.tags).toEqual([]); // no auto-tag
      // solution file written
      expect(existsSync(join(ws, '.guides', 'secure', 'solution.py'))).toBe(
        true,
      );
      expect(
        readFileSync(join(ws, '.guides', 'secure', 'solution.py'), 'utf8'),
      ).toBe('print(1)\n');
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('builds files/opened metadata when files provided', async () => {
    const ws = makeWorkspace();
    try {
      const result = await createAssessmentHandler({
        type: 'llm-based-auto-rubric',
        workspace: ws,
        payload: {
          instructions: 'x',
          files: ['loops.py'],
          rubrics: [{ title: 't', description: 'd', points: 1 }],
        },
      });
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.source.metadata.files).toEqual(['loops.py']);
      expect(parsed.source.metadata.opened).toEqual([
        { type: 'file', panelNumber: 0, content: 'loops.py' },
      ]);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('rejects payload with empty rubrics', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createAssessmentHandler({
          type: 'llm-based-auto-rubric',
          workspace: ws,
          payload: { instructions: 'x', rubrics: [] },
        }),
      ).rejects.toThrow();
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('does not overwrite existing solution file', async () => {
    const ws = makeWorkspace();
    try {
      const solutionPath = join(ws, '.guides', 'secure', 'sol.py');
      const { mkdirSync } = await import('node:fs');
      mkdirSync(join(ws, '.guides', 'secure'), { recursive: true });
      writeFileSync(solutionPath, 'EXISTING\n');
      await createAssessmentHandler({
        type: 'llm-based-auto-rubric',
        workspace: ws,
        payload: {
          instructions: 'x',
          rubrics: [{ title: 't', description: 'd', points: 1 }],
          solutions: [{ path: '.guides/secure/sol.py', content: 'NEW\n' }],
        },
      });
      expect(readFileSync(solutionPath, 'utf8')).toBe('EXISTING\n');
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});
