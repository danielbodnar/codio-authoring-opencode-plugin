import { describe, expect, test } from 'bun:test';
import { publishCourseInputSchema } from './publish-course';

describe('publishCourseInputSchema', () => {
  test('accepts valid input with workspace', () => {
    expect(() =>
      publishCourseInputSchema.parse({
        workspace: '/ws',
        manifestPath: '/ws/my-course/course-manifest.json',
      }),
    ).not.toThrow();
  });

  test('accepts input without workspace (defaults to CWD)', () => {
    expect(() =>
      publishCourseInputSchema.parse({ manifestPath: '/ws/my-course/course-manifest.json' }),
    ).not.toThrow();
  });

  test('rejects missing manifestPath', () => {
    expect(() => publishCourseInputSchema.parse({ workspace: '/ws' })).toThrow();
  });

  test('rejects empty manifestPath', () => {
    expect(() =>
      publishCourseInputSchema.parse({ workspace: '/ws', manifestPath: '' }),
    ).toThrow();
  });

  test('accepts all optional fields', () => {
    const result = publishCourseInputSchema.parse({
      workspace: '/ws',
      manifestPath: '/ws/my-course/course-manifest.json',
      dryRun: true,
      force: false,
      module: 'Basic Skills',
      assignment: 'Printing',
      changelog: 'Updated content',
      stack: 'e0195698-d647-4490-8834-350583b532eb:latest',
    });
    expect(result.dryRun).toBe(true);
    expect(result.module).toBe('Basic Skills');
    expect(result.workspace).toBe('/ws');
  });
});
