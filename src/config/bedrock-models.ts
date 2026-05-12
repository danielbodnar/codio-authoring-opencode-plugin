// Default AWS Bedrock cross-region inference profile IDs for the two model
// tiers the plugin uses. The plugin's config hook auto-registers these in
// opencodeConfig.provider['amazon-bedrock'].models if the user hasn't
// defined them themselves.
//
// Override at any time by adding `provider.amazon-bedrock.models.<key>.id`
// to your opencode.json (project-local) or ~/.config/opencode/config.json.
export const DEFAULT_BEDROCK_MODELS = {
  'sonnet-4-6': {
    id: 'us.anthropic.claude-sonnet-4-6',
    name: 'Claude Sonnet 4.6 (US cross-region)',
  },
  'haiku-4-5': {
    id: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    name: 'Claude Haiku 4.5 (US cross-region)',
  },
} as const;
