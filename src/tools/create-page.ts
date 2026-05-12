import { unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { resolveCodioPaths } from '../utils/codio-paths';
import { generateUuidV4 } from '../utils/uuid';

export const PAGE_TYPES = [
  'intro',
  'objectives',
  'instructional',
  'assessment',
  'conclusion',
] as const;

export const PAGE_LAYOUTS = ['1-panel', '2-panels-tree'] as const;

export const createPageInputSchema = z
  .object({
    workspace: z.string().min(1),
    stem: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'stem must be kebab-case'),
    title: z.string().min(1),
    type: z.enum(PAGE_TYPES),
    layout: z.enum(PAGE_LAYOUTS),
    learningObjectives: z.array(z.string()).default([]),
    files: z.array(z.string()).optional(),
    markdownBody: z.string(),
    chapterFolder: z
      .string()
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'chapterFolder must be a kebab-case directory name (no slashes, no ..)',
      )
      .optional(),
  })
  .refine(
    (v) => v.layout !== '2-panels-tree' || (v.files && v.files.length > 0),
    { message: 'layout=2-panels-tree requires files', path: ['files'] },
  );

export type CreatePageInput = z.infer<typeof createPageInputSchema>;

export interface FileEntry {
  path: string;
  panel: number;
  action: string;
}

export interface PageJson {
  id: string;
  title: string;
  type: 'page';
  contentType: 'markdown';
  layout: (typeof PAGE_LAYOUTS)[number];
  files: FileEntry[];
  teacherOnly: boolean;
  learningObjectives: string;
}

export function buildPageJson(input: CreatePageInput): PageJson {
  const files: FileEntry[] =
    input.layout === '2-panels-tree' && input.files && input.files.length > 0
      ? input.files.map((path) => ({ path, panel: 0, action: 'open' }))
      : [];

  return {
    id: generateUuidV4(),
    title: input.title,
    type: 'page',
    contentType: 'markdown',
    layout: input.layout,
    files,
    teacherOnly: false,
    learningObjectives: input.learningObjectives.join('; '),
  };
}

export interface CreatePageResult {
  uuid: string;
  stem: string;
  jsonPath: string;
  mdPath: string;
}

export function writeCreatedPage(
  workspace: string,
  chapterFolder: string | undefined,
  input: CreatePageInput,
): CreatePageResult {
  const { content } = resolveCodioPaths({ directory: workspace });
  const targetDir = chapterFolder ? join(content, chapterFolder) : content;
  const json = buildPageJson(input);
  const jsonPath = join(targetDir, `${input.stem}.json`);
  const mdPath = join(targetDir, `${input.stem}.md`);
  try {
    writeFileSync(jsonPath, `${JSON.stringify(json, null, 2)}\n`, {
      flag: 'wx',
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`stem already exists at ${targetDir}: ${input.stem}`);
    }
    throw err;
  }
  try {
    writeFileSync(mdPath, input.markdownBody, { flag: 'wx' });
  } catch (err) {
    // .md write failed: clean up the .json we just wrote
    try {
      unlinkSync(jsonPath);
    } catch {}
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`stem already exists at ${targetDir}: ${input.stem}`);
    }
    throw err;
  }
  return { uuid: json.id, stem: input.stem, jsonPath, mdPath };
}

export async function createPageHandler(
  raw: unknown,
): Promise<CreatePageResult> {
  const input = createPageInputSchema.parse(raw);
  return writeCreatedPage(input.workspace, input.chapterFolder, input);
}
