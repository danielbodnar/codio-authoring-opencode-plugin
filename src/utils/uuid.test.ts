import { describe, expect, test } from 'bun:test';
import { generateUuidV4, isUuidV4 } from './uuid';

describe('generateUuidV4', () => {
  test('produces a string matching the v4 format', () => {
    const u = generateUuidV4();
    expect(u).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  test('produces unique values', () => {
    const set = new Set(Array.from({ length: 100 }, () => generateUuidV4()));
    expect(set.size).toBe(100);
  });
});

describe('isUuidV4', () => {
  test('accepts a freshly generated UUID', () => {
    expect(isUuidV4(generateUuidV4())).toBe(true);
  });

  test('rejects non-v4 strings', () => {
    expect(isUuidV4('not-a-uuid')).toBe(false);
    expect(isUuidV4('00000000-0000-0000-0000-000000000000')).toBe(false);
    expect(isUuidV4('12345678-1234-5678-1234-567812345678')).toBe(false);
  });
});
