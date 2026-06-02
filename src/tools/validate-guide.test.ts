import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { validateGuideHandler } from './validate-guide';

const fixtures = join(__dirname, 'test', 'fixtures');

describe('validateGuideHandler', () => {
  test('valid-guide passes with no findings', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'valid-guide'),
    });
    expect(result.passed).toBe(true);
    expect(result.findings).toEqual([]);
  });

  test('broken-uuids reports invalid_uuid', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'broken-uuids'),
    });
    expect(result.passed).toBe(false);
    expect(result.findings.some((f) => f.category === 'invalid_uuid')).toBe(
      true,
    );
  });

  test('orphan-order reports orphan_order_stem', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'orphan-order'),
    });
    expect(
      result.findings.some((f) => f.category === 'orphan_order_stem'),
    ).toBe(true);
  });

  test('broken-embed reports broken_assessment_ref', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'broken-embed'),
    });
    expect(
      result.findings.some((f) => f.category === 'broken_assessment_ref'),
    ).toBe(true);
  });

  test('taskid-mismatch reports taskid_filename_mismatch', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'taskid-mismatch'),
    });
    expect(
      result.findings.some((f) => f.category === 'taskid_filename_mismatch'),
    ).toBe(true);
  });

  test('reports missing_content_dir when .guides/content is absent', async () => {
    const ws = '/tmp/nonexistent-codio-workspace-' + Date.now();
    const result = await validateGuideHandler({ workspace: ws });
    expect(
      result.findings.some((f) => f.category === 'missing_content_dir'),
    ).toBe(true);
  });

  test('double-header reports double_header warning', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'double-header'),
    });
    expect(result.findings.some((f) => f.category === 'double_header')).toBe(true);
    const warning = result.findings.find((f) => f.category === 'double_header');
    expect(warning?.severity).toBe('warning');
  });

  test('double-header still passes (warnings do not fail)', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'double-header'),
    });
    expect(result.passed).toBe(true);
  });

  test('bad-freeze reports freeze_syntax_error', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'bad-freeze'),
    });
    expect(result.findings.some((f) => f.category === 'freeze_syntax_error')).toBe(true);
    expect(result.passed).toBe(false);
  });

  test('bad-try-it reports try_it_syntax_error', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'bad-try-it'),
    });
    expect(result.findings.some((f) => f.category === 'try_it_syntax_error')).toBe(true);
    expect(result.passed).toBe(false);
  });

  test('missing-file reports missing_referenced_file warning', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'missing-file'),
    });
    expect(result.findings.some((f) => f.category === 'missing_referenced_file')).toBe(true);
    const warning = result.findings.find((f) => f.category === 'missing_referenced_file');
    expect(warning?.severity).toBe('warning');
  });

  test('missing-file still passes (warnings do not fail)', async () => {
    const result = await validateGuideHandler({
      workspace: join(fixtures, 'missing-file'),
    });
    expect(result.passed).toBe(true);
  });
});
