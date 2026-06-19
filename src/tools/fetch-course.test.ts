import { describe, expect, test } from 'bun:test';
import { fetchCourseInputSchema } from './fetch-course';

describe('fetchCourseInputSchema', () => {
  test('accepts valid input with workspace', () => {
    expect(() =>
      fetchCourseInputSchema.parse({ workspace: '/ws', courseId: 'abc123' }),
    ).not.toThrow();
  });

  test('accepts input without workspace (defaults to CWD)', () => {
    expect(() =>
      fetchCourseInputSchema.parse({ courseId: 'abc123' }),
    ).not.toThrow();
  });

  test('rejects missing courseId', () => {
    expect(() =>
      fetchCourseInputSchema.parse({ workspace: '/ws' }),
    ).toThrow();
  });

  test('accepts optional outputDir and domain', () => {
    const result = fetchCourseInputSchema.parse({
      workspace: '/ws',
      courseId: 'abc123',
      outputDir: 'my-course',
      domain: 'codio.co.uk',
    });
    expect(result.outputDir).toBe('my-course');
    expect(result.domain).toBe('codio.co.uk');
  });
});
