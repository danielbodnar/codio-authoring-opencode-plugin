import { describe, expect, test } from 'bun:test';
import { createAssessmentAuthorAgent } from './assessment-author';

describe('createAssessmentAuthorAgent', () => {
  test('permissions: read only', () => {
    const a = createAssessmentAuthorAgent();
    expect(a.config.permission).toEqual({
      read: 'allow',
      bash: 'deny',
      write: 'deny',
      edit: 'deny',
    });
  });

  test('prompt mentions create_assessment as the writer', () => {
    const a = createAssessmentAuthorAgent();
    const p = a.config.prompt as string;
    expect(p).toContain('create_assessment');
    expect(p.toLowerCase()).toContain('do not write');
  });

  test('prompt covers all five assessment types', () => {
    const p = createAssessmentAuthorAgent().config.prompt as string;
    expect(p).toContain('multiple-choice');
    expect(p).toContain('code-output-compare');
    expect(p).toContain('fill-in-the-blanks');
    expect(p).toContain('parsons-puzzle');
    expect(p).toContain('llm-based-auto-rubric');
  });

  test('mode is subagent', () => {
    expect(createAssessmentAuthorAgent().config.mode).toBe('subagent');
  });
});
