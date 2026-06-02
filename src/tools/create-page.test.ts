import { describe, expect, test } from 'bun:test';
import { isUuidV4 } from '../utils/uuid';
import { buildPageJson, validateFreezeDirectives, type CreatePageInput } from './create-page';

const baseInput: CreatePageInput = {
  workspace: '/tmp/ws',
  stem: 'intro-to-loops-a1b2',
  title: 'Intro to Loops',
  type: 'instructional',
  layout: '1-panel',
  learningObjectives: ['Explain what a loop is', 'Use a for loop'],
  markdownBody: '# Intro to Loops\n\nLoops repeat work.',
};

describe('buildPageJson', () => {
  test('stamps a v4 UUID into id', () => {
    const json = buildPageJson(baseInput);
    expect(isUuidV4(json.id)).toBe(true);
  });

  test('type is always the literal "page" — input categorization is not serialized', () => {
    const json = buildPageJson(baseInput);
    expect(json.type).toBe('page');
  });

  test('contentType is always "markdown"', () => {
    expect(buildPageJson(baseInput).contentType).toBe('markdown');
  });

  test('teacherOnly is always false', () => {
    expect(buildPageJson(baseInput).teacherOnly).toBe(false);
  });

  test('copies title and layout verbatim', () => {
    const json = buildPageJson(baseInput);
    expect(json.title).toBe(baseInput.title);
    expect(json.layout).toBe(baseInput.layout);
  });

  test('joins learningObjectives array with "; " into a string', () => {
    expect(buildPageJson(baseInput).learningObjectives).toBe(
      'Explain what a loop is; Use a for loop',
    );
  });

  test('empty learningObjectives array becomes empty string', () => {
    expect(
      buildPageJson({ ...baseInput, learningObjectives: [] })
        .learningObjectives,
    ).toBe('');
  });

  test('1-panel layout has empty files array', () => {
    expect(buildPageJson(baseInput).files).toEqual([]);
  });

  test('2-panels-tree layout builds files entries with panel=0 and action="open"', () => {
    const json = buildPageJson({
      ...baseInput,
      layout: '2-panels-tree',
      files: ['solution.py', 'README.md'],
    });
    expect(json.files).toEqual([
      { path: 'solution.py', panel: 0, action: 'open' },
      { path: 'README.md', panel: 0, action: 'open' },
    ]);
  });

  test('two invocations produce different UUIDs', () => {
    const a = buildPageJson(baseInput);
    const b = buildPageJson(baseInput);
    expect(a.id).not.toBe(b.id);
  });
});

describe('validateFreezeDirectives', () => {
  test('returns no errors for markdown with no freeze directives', () => {
    const md = '```python\nprint("hello")\n```\n';
    expect(validateFreezeDirectives(md)).toEqual([]);
  });

  test('returns no errors for well-formed Python freeze block', () => {
    const md = '```python\n# FREEZE CODE BEGIN\ndef f(): pass\n# FREEZE CODE END\n```\n';
    expect(validateFreezeDirectives(md)).toEqual([]);
  });

  test('returns no errors for well-formed JavaScript freeze block', () => {
    const md = '```javascript\n// FREEZE CODE BEGIN\nfunction f() {}\n// FREEZE CODE END\n```\n';
    expect(validateFreezeDirectives(md)).toEqual([]);
  });

  test('returns no errors for well-formed SQL freeze block', () => {
    const md = '```sql\n-- FREEZE CODE BEGIN\nSELECT 1;\n-- FREEZE CODE END\n```\n';
    expect(validateFreezeDirectives(md)).toEqual([]);
  });

  test('reports error when FREEZE CODE BEGIN has no matching END', () => {
    const md = '```python\n# FREEZE CODE BEGIN\ndef f(): pass\n```\n';
    const errors = validateFreezeDirectives(md);
    expect(errors.length).toBe(1);
    expect(errors[0]).toContain('unmatched');
  });

  test('reports error when FREEZE CODE END has no matching BEGIN', () => {
    const md = '```python\ndef f(): pass\n# FREEZE CODE END\n```\n';
    const errors = validateFreezeDirectives(md);
    expect(errors.length).toBe(1);
    expect(errors[0]).toContain('unmatched');
  });

  test('reports error when Python block uses // comment prefix', () => {
    const md = '```python\n// FREEZE CODE BEGIN\ndef f(): pass\n// FREEZE CODE END\n```\n';
    const errors = validateFreezeDirectives(md);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain('expected "#"');
  });

  test('reports error when JavaScript block uses # comment prefix', () => {
    const md = '```javascript\n# FREEZE CODE BEGIN\nfunction f() {}\n# FREEZE CODE END\n```\n';
    const errors = validateFreezeDirectives(md);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain('expected "//"');
  });

  test('returns no errors for plain code block without freeze directives', () => {
    const md = '```javascript\nconsole.log("hi");\n```\n';
    expect(validateFreezeDirectives(md)).toEqual([]);
  });
});

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPageHandler, writeCreatedPage } from './create-page';

function makeWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'codio-create-page-'));
  mkdirSync(join(dir, '.guides', 'content'), { recursive: true });
  return dir;
}

describe('writeCreatedPage', () => {
  test('writes JSON + MD pair under .guides/content', () => {
    const ws = makeWorkspace();
    try {
      const result = writeCreatedPage(ws, undefined, {
        ...baseInput,
        workspace: ws,
      });
      expect(existsSync(result.jsonPath)).toBe(true);
      expect(existsSync(result.mdPath)).toBe(true);
      expect(readFileSync(result.mdPath, 'utf8')).toContain('Intro to Loops');
      const parsed = JSON.parse(readFileSync(result.jsonPath, 'utf8'));
      expect(parsed.title).toBe('Intro to Loops');
      expect(parsed.type).toBe('page');
      expect(parsed.contentType).toBe('markdown');
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('writes under chapter folder when provided', () => {
    const ws = makeWorkspace();
    try {
      mkdirSync(join(ws, '.guides', 'content', 'chapter-one'), {
        recursive: true,
      });
      const result = writeCreatedPage(ws, 'chapter-one', {
        ...baseInput,
        workspace: ws,
        chapterFolder: 'chapter-one',
      });
      expect(result.jsonPath).toContain('/chapter-one/');
      expect(existsSync(result.jsonPath)).toBe(true);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});

describe('createPageHandler', () => {
  test('rejects duplicate stem', async () => {
    const ws = makeWorkspace();
    try {
      writeFileSync(
        join(ws, '.guides', 'content', `${baseInput.stem}.json`),
        '{}',
      );
      await expect(
        createPageHandler({ ...baseInput, workspace: ws }),
      ).rejects.toThrow(/stem already exists/);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('createPageHandler rejects invalid input via zod (bad stem)', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createPageHandler({ ...baseInput, workspace: ws, stem: 'NotKebab' }),
      ).rejects.toThrow(/kebab-case/);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('createPageHandler rejects chapterFolder with traversal attempt', async () => {
    await expect(
      createPageHandler({ ...baseInput, chapterFolder: '../../escape' }),
    ).rejects.toThrow();
  });

  test('createPageHandler rejects chapterFolder with absolute path', async () => {
    await expect(
      createPageHandler({ ...baseInput, chapterFolder: '/etc/passwd' }),
    ).rejects.toThrow();
  });

  test('createPageHandler rejects markdown with unmatched freeze directive', async () => {
    const ws = makeWorkspace();
    try {
      await expect(
        createPageHandler({
          ...baseInput,
          workspace: ws,
          markdownBody: '```python\n# FREEZE CODE BEGIN\ndef f(): pass\n```\n',
        }),
      ).rejects.toThrow(/Freeze directive validation failed/);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });

  test('createPageHandler rejects when md exists even though json does not', async () => {
    const ws = makeWorkspace();
    try {
      writeFileSync(
        join(ws, '.guides', 'content', `${baseInput.stem}.md`),
        '# pre-existing',
      );
      await expect(
        createPageHandler({ ...baseInput, workspace: ws }),
      ).rejects.toThrow(/stem already exists/);
      // The pre-existing .md should be untouched
      expect(
        readFileSync(
          join(ws, '.guides', 'content', `${baseInput.stem}.md`),
          'utf8',
        ),
      ).toBe('# pre-existing');
      // No .json should have been created
      expect(
        existsSync(join(ws, '.guides', 'content', `${baseInput.stem}.json`)),
      ).toBe(false);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});
