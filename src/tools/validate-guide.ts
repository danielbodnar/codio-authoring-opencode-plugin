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
  | 'taskid_filename_mismatch'
  | 'double_header'
  | 'freeze_syntax_error'
  | 'try_it_syntax_error'
  | 'missing_referenced_file';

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

const LANG_COMMENT_PREFIX: Record<string, string> = {
  python: '#', py: '#', bash: '#', sh: '#', ruby: '#', rb: '#',
  javascript: '//', js: '//', typescript: '//', ts: '//',
  java: '//', c: '//', cpp: '//', 'c++': '//',
  sql: '--',
};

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

function findFirstH1(markdown: string): string | null {
  const match = markdown.match(/^# (.+)$/m);
  return match ? (match[1] ?? '').trim() : null;
}

function checkFreezeDirectives(markdown: string): string[] {
  const errors: string[] = [];
  const fenceRe = /^```(\w*)\n([\s\S]*?)^```/gm;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(markdown)) !== null) {
    const lang = (match[1] ?? '').toLowerCase();
    const code = match[2] ?? '';
    const beginCount = (code.match(/FREEZE CODE BEGIN/g) ?? []).length;
    const endCount = (code.match(/FREEZE CODE END/g) ?? []).length;
    if (beginCount !== endCount) {
      errors.push(
        `\`\`\`${lang || 'code'} block: ${beginCount} FREEZE CODE BEGIN vs ${endCount} FREEZE CODE END`,
      );
      continue;
    }
    if (beginCount === 0) continue;
    const expectedPrefix = LANG_COMMENT_PREFIX[lang];
    if (!expectedPrefix) continue;
    for (const m of code.matchAll(/^(.+?)FREEZE CODE BEGIN/gm)) {
      const actualPrefix = (m[1] ?? '').trim();
      if (actualPrefix !== expectedPrefix) {
        errors.push(
          `\`\`\`${lang} block uses "${actualPrefix} FREEZE CODE BEGIN", expected "${expectedPrefix} FREEZE CODE BEGIN"`,
        );
        break;
      }
    }
  }
  return errors;
}

function findMalformedTryIt(markdown: string): string[] {
  const errors: string[] = [];
  // Match {Try it} not followed by ( on the same token boundary
  const re = /\{Try it\}(?!\()/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown)) !== null) {
    const lineNum = markdown.slice(0, m.index).split('\n').length;
    errors.push(`Line ~${lineNum}: {Try it} missing command parentheses — expected {Try it}(command)`);
  }
  return errors;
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

  // 5. Double headers — page title matches first H1 in markdown body
  for (const f of walkJsonFiles(content)) {
    if (f.endsWith('/index.json')) continue;
    let pageTitle: string | undefined;
    try {
      const parsed = JSON.parse(readFileSync(f, 'utf8')) as { title?: string };
      pageTitle = parsed?.title;
    } catch {
      continue;
    }
    if (!pageTitle) continue;
    const mdPath = f.replace(/\.json$/, '.md');
    if (!existsSync(mdPath)) continue;
    const body = readFileSync(mdPath, 'utf8');
    const firstH1 = findFirstH1(body);
    if (firstH1 && firstH1 === pageTitle) {
      findings.push({
        category: 'double_header',
        detail: `${relative(input.workspace, mdPath)}: first H1 "${firstH1}" duplicates page title — remove H1 from body`,
        severity: 'warning',
      });
    }
  }

  // 6. Freeze directive syntax — unmatched BEGIN/END or wrong comment prefix
  for (const md of walkMdFiles(content)) {
    const body = readFileSync(md, 'utf8');
    for (const err of checkFreezeDirectives(body)) {
      findings.push({
        category: 'freeze_syntax_error',
        detail: `${relative(input.workspace, md)}: ${err}`,
        severity: 'error',
      });
    }
  }

  // 7. Try It button syntax — {Try it} without (command)
  for (const md of walkMdFiles(content)) {
    const body = readFileSync(md, 'utf8');
    for (const err of findMalformedTryIt(body)) {
      findings.push({
        category: 'try_it_syntax_error',
        detail: `${relative(input.workspace, md)}: ${err}`,
        severity: 'error',
      });
    }
  }

  // 8. Referenced files in page JSON exist in workspace
  for (const f of walkJsonFiles(content)) {
    if (f.endsWith('/index.json')) continue;
    let parsed: { files?: Array<{ path?: string }> } | undefined;
    try {
      parsed = JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      continue;
    }
    for (const entry of parsed?.files ?? []) {
      const filePath = entry?.path;
      if (!filePath) continue;
      if (!existsSync(join(input.workspace, filePath))) {
        findings.push({
          category: 'missing_referenced_file',
          detail: `${relative(input.workspace, f)}: references file "${filePath}" which does not exist in workspace`,
          severity: 'warning',
        });
      }
    }
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  return { findings, passed: errorCount === 0 };
}
