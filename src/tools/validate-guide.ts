import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { z } from 'zod';
import { resolveCodioPaths } from '../utils/codio-paths';
import { ANY_TASKID_RE } from '../utils/taskid';
import { isUuidV4 } from '../utils/uuid';

export const validateGuideInputSchema = z.object({
  workspace: z.string().min(1),
});

export type ValidateGuideInput = z.infer<typeof validateGuideInputSchema>;

export type FindingCategory =
  | 'missing_content_dir'
  | 'invalid_uuid'
  | 'orphan_order_stem'
  | 'broken_assessment_ref'
  | 'taskid_filename_mismatch';

export interface Finding {
  category: FindingCategory;
  detail: string;
  severity: 'error' | 'warning';
}

export interface ValidateGuideResult {
  findings: Finding[];
  passed: boolean;
}

function walkJsonFiles(root: string): string[] {
  if (!existsSync(root)) return [];
  const out: string[] = [];
  for (const name of readdirSync(root)) {
    const p = join(root, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walkJsonFiles(p));
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

function walkMdFiles(root: string): string[] {
  if (!existsSync(root)) return [];
  const out: string[] = [];
  for (const name of readdirSync(root)) {
    const p = join(root, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walkMdFiles(p));
    else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

function collectIdFields(value: unknown, out: string[]): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const v of value) collectIdFields(v, out);
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if ((k === 'id' || k === '_id') && typeof v === 'string' && v.length > 0) {
      out.push(v);
    }
    collectIdFields(v, out);
  }
}

export async function validateGuideHandler(
  raw: unknown,
): Promise<ValidateGuideResult> {
  const input = validateGuideInputSchema.parse(raw);
  const { guides, content, assessments } = resolveCodioPaths({
    directory: input.workspace,
  });
  const findings: Finding[] = [];

  if (!existsSync(content)) {
    findings.push({
      category: 'missing_content_dir',
      detail: `${content} does not exist`,
      severity: 'error',
    });
    return { findings, passed: false };
  }

  // 1. UUID validity across every JSON under .guides/
  for (const f of walkJsonFiles(guides)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      continue;
    }
    const ids: string[] = [];
    collectIdFields(parsed, ids);
    for (const id of ids) {
      if (!isUuidV4(id)) {
        findings.push({
          category: 'invalid_uuid',
          detail: `${relative(input.workspace, f)}: ${id}`,
          severity: 'error',
        });
      }
    }
  }

  // 2. Order arrays must reference existing stems (page pair OR chapter folder)
  for (const f of walkJsonFiles(content)) {
    if (!f.endsWith('/index.json')) continue;
    let parsed: { order?: string[] } | undefined;
    try {
      parsed = JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      continue;
    }
    const base = f.slice(0, -'/index.json'.length);
    for (const stem of parsed?.order ?? []) {
      const jsonPair =
        existsSync(join(base, `${stem}.json`)) &&
        existsSync(join(base, `${stem}.md`));
      const chapter = existsSync(join(base, stem, 'index.json'));
      if (!jsonPair && !chapter) {
        findings.push({
          category: 'orphan_order_stem',
          detail: `${relative(input.workspace, f)} references missing stem '${stem}'`,
          severity: 'error',
        });
      }
    }
  }

  // 3. Assessment embeds resolve (type-agnostic)
  for (const md of walkMdFiles(content)) {
    const body = readFileSync(md, 'utf8');
    const re = new RegExp(ANY_TASKID_RE.source, 'g');
    for (const match of body.matchAll(re)) {
      const tid = match[0];
      if (!existsSync(join(assessments, `${tid}.json`))) {
        findings.push({
          category: 'broken_assessment_ref',
          detail: `${relative(input.workspace, md)} references missing ${tid}.json`,
          severity: 'error',
        });
      }
    }
  }

  // 4. Each assessment JSON's taskId matches its filename stem
  if (existsSync(assessments)) {
    for (const f of walkJsonFiles(assessments)) {
      if (!f.endsWith('.json')) continue;
      const expected = f
        .split('/')
        .pop()!
        .replace(/\.json$/, '');
      let parsed: { taskId?: string } | undefined;
      try {
        parsed = JSON.parse(readFileSync(f, 'utf8'));
      } catch {
        continue;
      }
      const actual = parsed?.taskId ?? '';
      if (expected !== actual) {
        findings.push({
          category: 'taskid_filename_mismatch',
          detail: `${relative(input.workspace, f)}: filename '${expected}' vs taskId '${actual}'`,
          severity: 'error',
        });
      }
    }
  }

  return { findings, passed: findings.length === 0 };
}
