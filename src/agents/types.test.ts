import { describe, expect, test } from 'bun:test';
import { resolvePrompt } from './types';

describe('resolvePrompt', () => {
  test('returns base when no custom or append', () => {
    expect(resolvePrompt('base')).toBe('base');
  });

  test('custom replaces base entirely', () => {
    expect(resolvePrompt('base', 'custom')).toBe('custom');
  });

  test('append adds to base separated by blank line', () => {
    expect(resolvePrompt('base', undefined, 'extra')).toBe('base\n\nextra');
  });

  test('custom wins over append when both provided', () => {
    expect(resolvePrompt('base', 'custom', 'extra')).toBe('custom');
  });
});
