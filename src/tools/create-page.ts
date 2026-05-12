import { z } from 'zod';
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
    chapterFolder: z.string().optional(),
  })
  .refine(
    (v) => v.layout !== '2-panels-tree' || (v.files && v.files.length > 0),
    { message: 'layout=2-panels-tree requires files', path: ['files'] },
  );

export type CreatePageInput = z.infer<typeof createPageInputSchema>;

export interface PageJson {
  id: string;
  title: string;
  type: (typeof PAGE_TYPES)[number];
  layout: (typeof PAGE_LAYOUTS)[number];
  learningObjectives: string[];
  files?: string[];
}

export function buildPageJson(input: CreatePageInput): PageJson {
  const json: PageJson = {
    id: generateUuidV4(),
    title: input.title,
    type: input.type,
    layout: input.layout,
    learningObjectives: input.learningObjectives,
  };
  if (input.layout === '2-panels-tree' && input.files) {
    json.files = input.files;
  }
  return json;
}
