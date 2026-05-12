import { describe, expect, test } from 'bun:test';
import type { PluginConfig } from '../config';
import { createAgents, getAgentConfigs, getDisabledAgents } from './index';

function cfg(overrides: Partial<PluginConfig> = {}): PluginConfig {
  return {
    agents: {},
    disabledAgents: [],
    defaultModels: {
      primary: 'us.anthropic.claude-sonnet-4-6',
      cheap: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    },
    ...overrides,
  } as PluginConfig;
}

describe('createAgents', () => {
  test('returns 6 agents by default', () => {
    const a = createAgents(cfg());
    expect(a.map((x) => x.name).sort()).toEqual(
      [
        'assessment-author',
        'codio-orchestrator',
        'outline-architect',
        'page-author',
        'source-ingester',
        'validator',
      ].sort(),
    );
  });

  test('applies cheap model to source-ingester by default', () => {
    const a = createAgents(cfg());
    const ingester = a.find((x) => x.name === 'source-ingester')!;
    expect(ingester.config.model).toBe(
      'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    );
  });

  test('applies primary model to other agents by default', () => {
    const a = createAgents(cfg());
    const author = a.find((x) => x.name === 'page-author')!;
    expect(author.config.model).toBe('us.anthropic.claude-sonnet-4-6');
  });

  test('user agent override wins over defaults', () => {
    const a = createAgents(
      cfg({
        agents: {
          'page-author': {
            model: 'us.anthropic.claude-opus-4-7',
            temperature: 0.5,
          },
        },
      }),
    );
    const author = a.find((x) => x.name === 'page-author')!;
    expect(author.config.model).toBe('us.anthropic.claude-opus-4-7');
    expect(author.config.temperature).toBe(0.5);
  });

  test('disabledAgents omits the agent and informs the orchestrator', () => {
    const a = createAgents(cfg({ disabledAgents: ['source-ingester'] }));
    expect(a.map((x) => x.name)).not.toContain('source-ingester');
    const orchestrator = a.find((x) => x.name === 'codio-orchestrator')!;
    expect(orchestrator.config.prompt as string).not.toContain(
      '@source-ingester',
    );
  });
});

describe('getAgentConfigs', () => {
  test('returns a name→config map', () => {
    const a = createAgents(cfg());
    const map = getAgentConfigs(a);
    expect(map['codio-orchestrator']).toBeDefined();
    expect(map['outline-architect']).toBeDefined();
  });
});

describe('getDisabledAgents', () => {
  test('returns a Set of disabled names', () => {
    expect(getDisabledAgents(cfg({ disabledAgents: ['validator'] }))).toEqual(
      new Set(['validator']),
    );
  });
});
