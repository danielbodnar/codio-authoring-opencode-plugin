import { describe, expect, test } from 'bun:test';
import { createOutlineArchitectAgent } from './outline-architect';

describe('createOutlineArchitectAgent', () => {
  test('returns expected shape with default config', () => {
    const a = createOutlineArchitectAgent('us.anthropic.claude-sonnet-4-6');
    expect(a.name).toBe('outline-architect');
    expect(a.config.model).toBe('us.anthropic.claude-sonnet-4-6');
    expect(typeof a.config.prompt).toBe('string');
    expect((a.config.prompt as string).length).toBeGreaterThan(100);
  });

  test('permissions are read-only', () => {
    const a = createOutlineArchitectAgent();
    expect(a.config.permission).toEqual({
      read: 'allow',
      bash: 'deny',
      write: 'deny',
      edit: 'deny',
    });
  });

  test('mode is subagent', () => {
    const a = createOutlineArchitectAgent();
    expect(a.config.mode).toBe('subagent');
  });

  test('prompt does not mention multi-chapter structural option', () => {
    const a = createOutlineArchitectAgent();
    const prompt = a.config.prompt as string;
    expect(prompt).not.toMatch(/^### Chaptered/m);
  });

  test('customPrompt replaces base entirely', () => {
    const a = createOutlineArchitectAgent(undefined, 'REPLACED');
    expect(a.config.prompt).toBe('REPLACED');
  });

  test('appendPrompt is appended to base', () => {
    const a = createOutlineArchitectAgent(undefined, undefined, 'EXTRA');
    expect((a.config.prompt as string).endsWith('EXTRA')).toBe(true);
  });
});
