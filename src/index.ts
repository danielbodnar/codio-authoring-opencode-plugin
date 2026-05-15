import type { Plugin } from '@opencode-ai/plugin';
import { createAgents, getAgentConfigs } from './agents';
import { buildOrchestratorPrompt } from './agents/orchestrator';
import { loadPluginConfig } from './config';
import { DEFAULT_BEDROCK_MODELS } from './config/bedrock-models';
import { tools } from './tools';

// The SDK's Plugin type returns Promise<Hooks>, which doesn't include `name`
// or `agent`. Our plugin returns a superset object that includes those fields
// (opencode reads them by convention). We cast through `unknown` to satisfy TS.
const CodioAuthoringPlugin = (async (ctx: { directory: string }) => {
  const config = loadPluginConfig(ctx.directory);
  const agentDefs = createAgents(config);
  const agents = getAgentConfigs(agentDefs);
  const disabledAgents = new Set(config.disabledAgents);
  const sessionAgentMap = new Map<string, string>();

  return {
    name: 'codio-authoring-opencode',

    agent: agents,
    tool: tools,

    config: async (opencodeConfig: Record<string, unknown>) => {
      // Unconditional default_agent set per spec
      opencodeConfig.default_agent = 'codio-orchestrator';

      // Auto-register the Bedrock models we use, if the user hasn't already.
      // Never overwrite a user-supplied model definition; only fill gaps.
      if (!opencodeConfig.provider) opencodeConfig.provider = {};
      const providerRoot = opencodeConfig.provider as Record<string, unknown>;
      if (!providerRoot['amazon-bedrock']) {
        providerRoot['amazon-bedrock'] = { models: {} };
      }
      const bedrock = providerRoot['amazon-bedrock'] as {
        models?: Record<string, unknown>;
        options?: Record<string, unknown>;
      };
      if (!bedrock.models) bedrock.models = {};
      // Bedrock SDK requires a region even with AWS_BEARER_TOKEN_BEDROCK.
      // Default to us-east-2 (the us.anthropic.* inference profiles are US-region).
      // Env vars (AWS_REGION / AWS_DEFAULT_REGION) and user config still win.
      if (!bedrock.options) bedrock.options = {};
      if (
        !(bedrock.options as Record<string, unknown>).region &&
        !process.env.AWS_REGION &&
        !process.env.AWS_DEFAULT_REGION
      ) {
        (bedrock.options as Record<string, unknown>).region = 'us-east-2';
      }
      for (const [key, def] of Object.entries(DEFAULT_BEDROCK_MODELS)) {
        if (!bedrock.models[key]) {
          bedrock.models[key] = { ...def };
        }
      }

      // Per-agent shallow merge: plugin defaults first, user overrides last
      if (!opencodeConfig.agent) {
        opencodeConfig.agent = { ...agents };
      } else {
        for (const [name, pluginAgent] of Object.entries(agents)) {
          const existing = (opencodeConfig.agent as Record<string, unknown>)[
            name
          ] as Record<string, unknown> | undefined;
          (opencodeConfig.agent as Record<string, unknown>)[name] = existing
            ? { ...(pluginAgent as Record<string, unknown>), ...existing }
            : { ...(pluginAgent as Record<string, unknown>) };
        }
      }

      // Register /validate-guide slash command
      if (!opencodeConfig.command) opencodeConfig.command = {};
      (opencodeConfig.command as Record<string, unknown>)['validate-guide'] = {
        template: 'Call the validate_guide tool for the current workspace',
        description:
          'Run structural validation on the current Codio assignment',
      };
    },

    // Track sessionID → agent for serve-mode prompt injection
    'chat.message': async (
      input: { sessionID: string; agent?: string },
      output?: { message?: { agent?: string } },
    ): Promise<void> => {
      const agent = input.agent ?? output?.message?.agent;
      if (agent) sessionAgentMap.set(input.sessionID, agent);
    },

    // Inject orchestrator prompt in serve-mode sessions where the registry doesn't carry it
    'experimental.chat.system.transform': async (
      input: { sessionID?: string },
      output: { system: string[] },
    ): Promise<void> => {
      const agentName = input.sessionID
        ? sessionAgentMap.get(input.sessionID)
        : undefined;
      if (agentName !== 'codio-orchestrator') return;
      const already = output.system.some(
        (s) =>
          typeof s === 'string' && s.includes('Codio Authoring Orchestrator'),
      );
      if (already) return;
      const orchestratorDef = agentDefs.find(
        (a) => a.name === 'codio-orchestrator',
      );
      const orchestratorPrompt =
        typeof orchestratorDef?.config?.prompt === 'string'
          ? orchestratorDef.config.prompt
          : buildOrchestratorPrompt(disabledAgents);
      output.system[0] =
        orchestratorPrompt +
        (output.system[0] ? `\n\n${output.system[0]}` : '');
    },
  };
}) as unknown as Plugin;

export default CodioAuthoringPlugin;

export type { AgentOverride, PluginConfig } from './config';
