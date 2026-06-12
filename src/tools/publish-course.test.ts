import { describe, expect, test } from 'bun:test';
import { publishCourseInputSchema } from './publish-course';

describe('publishCourseInputSchema', () => {
  test('accepts valid input', () => {
    expect(() =>
      publishCourseInputSchema.parse({ manifestPath: '/ws/my-course/course-manifest.json' }),
    ).not.toThrow();
  });

  test('rejects missing manifestPath', () => {
    expect(() => publishCourseInputSchema.parse({})).toThrow();
  });

  test('rejects empty manifestPath', () => {
    expect(() => publishCourseInputSchema.parse({ manifestPath: '' })).toThrow();
  });

  test('accepts all optional fields', () => {
    const result = publishCourseInputSchema.parse({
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
  });
});
