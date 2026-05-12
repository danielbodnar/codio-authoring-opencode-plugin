import type { PluginConfig } from '../config';
import { createAssessmentAuthorAgent } from './assessment-author';
import { createCodioOrchestratorAgent } from './orchestrator';
import { createOutlineArchitectAgent } from './outline-architect';
import { createPageAuthorAgent } from './page-author';
import { createSourceIngesterAgent } from './source-ingester';
import type { AgentDefinition } from './types';
import { createValidatorAgent } from './validator';

type AgentFactory = (
  model?: string,
  customPrompt?: string,
  customAppendPrompt?: string,
  disabledAgents?: Set<string>,
) => AgentDefinition;

interface FactoryEntry {
  name: string;
  factory: AgentFactory;
  defaultModelTier: 'primary' | 'cheap';
}

const FACTORIES: FactoryEntry[] = [
  {
    name: 'codio-orchestrator',
    factory: createCodioOrchestratorAgent,
    defaultModelTier: 'primary',
  },
  {
    name: 'outline-architect',
    factory: createOutlineArchitectAgent as AgentFactory,
    defaultModelTier: 'primary',
  },
  {
    name: 'page-author',
    factory: createPageAuthorAgent as AgentFactory,
    defaultModelTier: 'primary',
  },
  {
    name: 'assessment-author',
    factory: createAssessmentAuthorAgent as AgentFactory,
    defaultModelTier: 'primary',
  },
  {
    name: 'source-ingester',
    factory: createSourceIngesterAgent as AgentFactory,
    defaultModelTier: 'cheap',
  },
  {
    name: 'validator',
    factory: createValidatorAgent as AgentFactory,
    defaultModelTier: 'primary',
  },
];

export function getDisabledAgents(config: PluginConfig): Set<string> {
  return new Set(config.disabledAgents);
}

export function createAgents(config: PluginConfig): AgentDefinition[] {
  const disabled = getDisabledAgents(config);
  const agents: AgentDefinition[] = [];
  for (const { name, factory, defaultModelTier } of FACTORIES) {
    if (disabled.has(name)) continue;
    const override = config.agents[name];
    const model = override?.model ?? config.defaultModels[defaultModelTier];
    const definition = factory(
      model,
      override?.prompt,
      override?.appendPrompt,
      name === 'codio-orchestrator' ? disabled : undefined,
    );
    if (override?.temperature !== undefined) {
      definition.config.temperature = override.temperature;
    }
    agents.push(definition);
  }
  return agents;
}

export function getAgentConfigs(
  agents: AgentDefinition[],
): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  for (const a of agents) map[a.name] = a.config;
  return map;
}
