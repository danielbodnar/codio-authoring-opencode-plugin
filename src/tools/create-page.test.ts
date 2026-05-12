import { describe, expect, test } from 'bun:test';
import { buildPageJson, type CreatePageInput } from './create-page';
import { isUuidV4 } from '../utils/uuid';

const baseInput: CreatePageInput = {
  workspace: '/tmp/ws',
  stem: 'intro-to-loops-a1b2',
  title: 'Intro to Loops',
  type: 'instructional',
  layout: '1-panel',
  learningObjectives: ['Explain what a loop is'],
  markdownBody: '# Intro to Loops\n\nLoops repeat work.',
};

describe('buildPageJson', () => {
  test('stamps a v4 UUID into id', () => {
    const json = buildPageJson(baseInput);
    expect(isUuidV4(json.id)).toBe(true);
  });

  test('copies title/type/layout/learningObjectives verbatim', () => {
    const json = buildPageJson(baseInput);
    expect(json.title).toBe(baseInput.title);
    expect(json.type).toBe(baseInput.type);
    expect(json.layout).toBe(baseInput.layout);
    expect(json.learningObjectives).toEqual(baseInput.learningObjectives);
  });

  test('1-panel layout omits files', () => {
    const json = buildPageJson(baseInput);
    expect(json.files).toBeUndefined();
  });

  test('2-panels-tree layout includes files array', () => {
    const json = buildPageJson({
      ...baseInput,
      layout: '2-panels-tree',
      files: ['src/example.py'],
    });
    expect(json.files).toEqual(['src/example.py']);
  });

  test('two invocations produce different UUIDs', () => {
    const a = buildPageJson(baseInput);
    const b = buildPageJson(baseInput);
    expect(a.id).not.toBe(b.id);
  });
});
