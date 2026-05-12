import { describe, expect, test } from 'bun:test';
import { createSourceIngesterAgent } from './source-ingester';

describe('createSourceIngesterAgent', () => {
  test('permissions: read + bash, no write/edit', () => {
    const a = createSourceIngesterAgent();
    expect(a.config.permission).toEqual({
      read: 'allow',
      bash: 'allow',
      write: 'deny',
      edit: 'deny',
    });
  });

  test('prompt references the new materials path', () => {
    const p = createSourceIngesterAgent().config.prompt as string;
    expect(p).toContain('.guides/secure/materials');
  });

  test('mode is subagent', () => {
    expect(createSourceIngesterAgent().config.mode).toBe('subagent');
  });

  test('customPrompt replaces base entirely', () => {
    const a = createSourceIngesterAgent(undefined, 'REPLACED');
    expect(a.config.prompt).toBe('REPLACED');
  });
});
