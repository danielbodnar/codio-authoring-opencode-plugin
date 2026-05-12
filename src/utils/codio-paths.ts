import { join } from 'node:path';

export interface CodioPaths {
  workspace: string;
  guides: string;
  content: string;
  assessments: string;
  secure: string;
  materials: string;
  pluginDir: string;
}

export function resolveCodioPaths(ctx: { directory: string }): CodioPaths {
  const workspace = ctx.directory.replace(/\/+$/, '');
  return {
    workspace,
    guides: join(workspace, '.guides'),
    content: join(workspace, '.guides', 'content'),
    assessments: join(workspace, '.guides', 'assessments'),
    secure: join(workspace, '.guides', 'secure'),
    materials: join(workspace, '.guides', 'secure', 'materials'),
    pluginDir: join(workspace, '.guides', 'secure', 'codio-authoring-opencode'),
  };
}
