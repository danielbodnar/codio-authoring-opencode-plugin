import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const DEFAULT_PRIMARY = 'us.anthropic.claude-sonnet-4-6';
const DEFAULT_CHEAP = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';

export const agentOverrideSchema = z.object({
  model: z.string().optional(),
  prompt: z.string().optional(),
  appendPrompt: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  skills: z.array(z.string()).optional(),
});

export const pluginConfigSchema = z
  .object({
    agents: z.record(z.string(), agentOverrideSchema).default(() => ({})),
    disabledAgents: z.array(z.string()).default(() => []),
    defaultModels: z
      .object({
        primary: z.string().default(DEFAULT_PRIMARY),
        cheap: z.string().default(DEFAULT_CHEAP),
      })
      .default(() => ({
        primary: DEFAULT_PRIMARY,
        cheap: DEFAULT_CHEAP,
      })),
  })
  .default(() => ({
    agents: {},
    disabledAgents: [],
    defaultModels: { primary: DEFAULT_PRIMARY, cheap: DEFAULT_CHEAP },
  }));

export type PluginConfig = z.infer<typeof pluginConfigSchema>;
export type AgentOverride = z.infer<typeof agentOverrideSchema>;

export function loadPluginConfig(directory: string): PluginConfig {
  const candidate = join(directory, 'codio-authoring.json');
  if (!existsSync(candidate)) {
    return pluginConfigSchema.parse({});
  }
  const text = readFileSync(candidate, 'utf8');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON in ${candidate}: ${msg}`);
  }
  try {
    return pluginConfigSchema.parse(raw);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const detail = err.issues
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid config in ${candidate}: ${detail}`);
    }
    throw err;
  }
}
