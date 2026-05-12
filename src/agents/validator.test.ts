import { describe, expect, test } from 'bun:test';
import { createValidatorAgent } from './validator';

describe('createValidatorAgent', () => {
  test('permissions: read only', () => {
    const a = createValidatorAgent();
    expect(a.config.permission).toEqual({
      read: 'allow',
      bash: 'deny',
      write: 'deny',
      edit: 'deny',
    });
  });

  test('prompt distinguishes its role from the validate_guide tool', () => {
    const p = createValidatorAgent().config.prompt as string;
    expect(p).toContain('validate_guide');
    expect(p.toLowerCase()).toContain('content-quality');
  });

  test('mode is subagent', () => {
    expect(createValidatorAgent().config.mode).toBe('subagent');
  });
});
