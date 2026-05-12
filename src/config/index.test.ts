import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPluginConfig, type PluginConfig } from './index';

function makeDir(): string {
  return mkdtempSync(join(tmpdir(), 'codio-config-'));
}

describe('loadPluginConfig', () => {
  test('returns defaults when no file present', () => {
    const dir = makeDir();
    try {
      const cfg = loadPluginConfig(dir);
      expect(cfg.defaultModels.primary).toBe('us.anthropic.claude-sonnet-4-6');
      expect(cfg.defaultModels.cheap).toBe(
        'us.anthropic.claude-haiku-4-5-20251001-v1:0',
      );
      expect(cfg.agents).toEqual({});
      expect(cfg.disabledAgents).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('reads codio-authoring.json from workspace root and overrides defaults', () => {
    const dir = makeDir();
    try {
      writeFileSync(
        join(dir, 'codio-authoring.json'),
        JSON.stringify({
          defaultModels: { primary: 'us.anthropic.claude-opus-4-7' },
          disabledAgents: ['source-ingester'],
          agents: {
            'codio-orchestrator': { temperature: 0.2 },
          },
        }),
      );
      const cfg = loadPluginConfig(dir);
      expect(cfg.defaultModels.primary).toBe('us.anthropic.claude-opus-4-7');
      expect(cfg.defaultModels.cheap).toBe(
        'us.anthropic.claude-haiku-4-5-20251001-v1:0',
      );
      expect(cfg.disabledAgents).toEqual(['source-ingester']);
      expect(cfg.agents['codio-orchestrator']?.temperature).toBe(0.2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects malformed config', () => {
    const dir = makeDir();
    try {
      writeFileSync(
        join(dir, 'codio-authoring.json'),
        '{ "agents": "not an object" }',
      );
      expect(() => loadPluginConfig(dir)).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
