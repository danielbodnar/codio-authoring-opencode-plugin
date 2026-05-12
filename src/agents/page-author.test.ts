import { describe, expect, test } from 'bun:test';
import { createPageAuthorAgent } from './page-author';

describe('createPageAuthorAgent', () => {
  test('permissions: read+edit only, no write/bash', () => {
    const a = createPageAuthorAgent();
    expect(a.config.permission).toEqual({
      read: 'allow',
      edit: 'allow',
      write: 'deny',
      bash: 'deny',
    });
  });

  test('prompt instructs the agent NOT to write JSON or files directly', () => {
    const a = createPageAuthorAgent();
    const prompt = a.config.prompt as string;
    expect(prompt.toLowerCase()).toContain('do not write');
    expect(prompt).toContain('create_page');
  });

  test('mode is subagent', () => {
    const a = createPageAuthorAgent();
    expect(a.config.mode).toBe('subagent');
  });

  test('customPrompt replaces base entirely', () => {
    const a = createPageAuthorAgent(undefined, 'REPLACED');
    expect(a.config.prompt).toBe('REPLACED');
  });

  test('appendPrompt is appended to base', () => {
    const a = createPageAuthorAgent(undefined, undefined, 'EXTRA');
    expect((a.config.prompt as string).endsWith('EXTRA')).toBe(true);
  });
});
