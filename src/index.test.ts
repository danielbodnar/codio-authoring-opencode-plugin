import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import CodioAuthoringPlugin from './index';

function makeCtx() {
  const directory = mkdtempSync(join(tmpdir(), 'codio-plugin-ctx-'));
  return {
    directory,
    cleanup: () => rmSync(directory, { recursive: true, force: true }),
    client: {
      app: {
        log: async () => undefined,
      },
    },
  };
}

describe('CodioAuthoringPlugin', () => {
  test('returns plugin object with agent, tool, config', async () => {
    const ctx = makeCtx();
    try {
      const plugin = await (
        CodioAuthoringPlugin as unknown as (c: typeof ctx) => Promise<unknown>
      )(ctx);
      const p = plugin as {
        name: string;
        agent: Record<string, unknown>;
        tool: Record<string, unknown>;
        config: (oc: Record<string, unknown>) => Promise<void>;
      };
      expect(p.name).toBe('codio-authoring-opencode');
      expect(Object.keys(p.agent).sort()).toEqual(
        [
          'assessment-author',
          'codio-orchestrator',
          'outline-architect',
          'page-author',
          'source-ingester',
          'validator',
        ].sort(),
      );
      expect(p.tool.create_page).toBeDefined();
      expect(p.tool.create_assessment).toBeDefined();
      expect(p.tool.validate_guide).toBeDefined();
    } finally {
      ctx.cleanup();
    }
  });

  test('config hook sets default_agent to codio-orchestrator unconditionally', async () => {
    const ctx = makeCtx();
    try {
      const plugin = (await (
        CodioAuthoringPlugin as unknown as (c: typeof ctx) => Promise<unknown>
      )(ctx)) as {
        config: (oc: Record<string, unknown>) => Promise<void>;
      };
      const oc: Record<string, unknown> = {};
      await plugin.config(oc);
      expect(oc.default_agent).toBe('codio-orchestrator');
    } finally {
      ctx.cleanup();
    }
  });

  test('config hook preserves user-supplied agent fields (shallow merge user-wins)', async () => {
    const ctx = makeCtx();
    try {
      const plugin = (await (
        CodioAuthoringPlugin as unknown as (c: typeof ctx) => Promise<unknown>
      )(ctx)) as {
        config: (oc: Record<string, unknown>) => Promise<void>;
      };
      const oc = {
        agent: {
          'page-author': { permission: { read: 'deny' } },
        },
      };
      await plugin.config(oc);
      const merged = (
        oc.agent as Record<
          string,
          { permission?: Record<string, string> } | undefined
        >
      )['page-author'];
      // User's permission wins
      expect(merged?.permission?.read).toBe('deny');
    } finally {
      ctx.cleanup();
    }
  });

  test('config hook registers /validate-guide command', async () => {
    const ctx = makeCtx();
    try {
      const plugin = (await (
        CodioAuthoringPlugin as unknown as (c: typeof ctx) => Promise<unknown>
      )(ctx)) as {
        config: (oc: Record<string, unknown>) => Promise<void>;
      };
      const oc: Record<string, unknown> = {};
      await plugin.config(oc);
      const cmd = (oc.command as Record<string, unknown>)?.['validate-guide'];
      expect(cmd).toBeDefined();
    } finally {
      ctx.cleanup();
    }
  });

  test('config hook auto-registers amazon-bedrock models when missing', async () => {
    const ctx = makeCtx();
    try {
      const plugin = (await (
        CodioAuthoringPlugin as unknown as (c: typeof ctx) => Promise<unknown>
      )(ctx)) as {
        config: (oc: Record<string, unknown>) => Promise<void>;
      };
      const oc: Record<string, unknown> = {};
      await plugin.config(oc);
      const provider = oc.provider as Record<string, { models: Record<string, { id: string }> }>;
      const bedrock = provider['amazon-bedrock'];
      expect(bedrock).toBeDefined();
      expect(bedrock?.models['sonnet-4-6']?.id).toBe('us.anthropic.claude-sonnet-4-6');
      expect(bedrock?.models['haiku-4-5']?.id).toBe('us.anthropic.claude-haiku-4-5-20251001-v1:0');
      const bedrockWithOpts = bedrock as unknown as {
        options?: { region?: string };
      };
      expect(bedrockWithOpts.options?.region).toBe('us-east-2');
    } finally {
      ctx.cleanup();
    }
  });

  test('config hook does not overwrite user-defined bedrock models', async () => {
    const ctx = makeCtx();
    try {
      const plugin = (await (
        CodioAuthoringPlugin as unknown as (c: typeof ctx) => Promise<unknown>
      )(ctx)) as {
        config: (oc: Record<string, unknown>) => Promise<void>;
      };
      const oc: Record<string, unknown> = {
        provider: {
          'amazon-bedrock': {
            models: {
              'sonnet-4-6': { id: 'arn:aws:bedrock:us-east-1:xxx:custom' },
            },
          },
        },
      };
      await plugin.config(oc);
      const provider = oc.provider as Record<string, { models: Record<string, { id: string }> }>;
      const bedrock = provider['amazon-bedrock'];
      // User-supplied id is preserved
      expect(bedrock?.models['sonnet-4-6']?.id).toBe('arn:aws:bedrock:us-east-1:xxx:custom');
      // Haiku still auto-registered (gap-fill)
      expect(bedrock?.models['haiku-4-5']?.id).toBe('us.anthropic.claude-haiku-4-5-20251001-v1:0');
    } finally {
      ctx.cleanup();
    }
  });
});
