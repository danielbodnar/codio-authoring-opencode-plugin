import { describe, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildMcqAssessment, createAssessmentHandler } from './create-assessment';
import { isTaskId } from '../utils/taskid';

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
