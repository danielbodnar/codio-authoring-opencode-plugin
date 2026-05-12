/**
 * AgentConfig is defined locally because the @opencode-ai/sdk does not expose it
 * through any of its public entry points (., ./client, ./server, ./v2, ./v2/client,
 * ./v2/gen/client, ./v2/server). The type lives at dist/v2/gen/types.gen.d.ts but
 * is not re-exported. The fields below mirror the upstream definition for the
 * properties this plugin uses; add more as needed.
 */
export interface AgentConfig {
  mode?: 'subagent' | 'primary' | 'all';
  model?: string;
  prompt?: string;
  temperature?: number;
  /** Tool permission map — key is tool name, value enables/disables it */
  tools?: Record<string, boolean>;
  description?: string;
  options?: Record<string, unknown>;
  permission?: {
    read?: 'allow' | 'deny';
    write?: 'allow' | 'deny';
    edit?: 'allow' | 'deny';
    bash?: 'allow' | 'deny';
    /**
     * Gates the built-in interactive question capability — when 'allow',
     * the agent can render multiple-choice + type-your-own prompts to the
     * user via opencode's question UI. Set this on primary agents so they
     * behave like the built-in `build` agent during clarification.
     */
    question?: 'allow' | 'ask' | 'deny';
    webfetch?: 'allow' | 'deny';
  };
}

export interface AgentDefinition {
  name: string;
  displayName?: string;
  description?: string;
  config: AgentConfig;
}

export function resolvePrompt(
  base: string,
  customPrompt?: string,
  customAppendPrompt?: string,
): string {
  if (customPrompt) return customPrompt;
  if (customAppendPrompt) return `${base}\n\n${customAppendPrompt}`;
  return base;
}
