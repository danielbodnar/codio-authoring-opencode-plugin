import { describe, expect, test } from 'bun:test';
import { resolveCodioPaths } from './codio-paths';

describe('resolveCodioPaths', () => {
  test('returns all standard codio paths joined under workspace', () => {
    const paths = resolveCodioPaths({ directory: '/workspace' });
    expect(paths.workspace).toBe('/workspace');
    expect(paths.guides).toBe('/workspace/.guides');
    expect(paths.content).toBe('/workspace/.guides/content');
    expect(paths.assessments).toBe('/workspace/.guides/assessments');
    expect(paths.secure).toBe('/workspace/.guides/secure');
    expect(paths.materials).toBe('/workspace/.guides/secure/materials');
    expect(paths.pluginDir).toBe(
      '/workspace/.guides/secure/codio-authoring-opencode',
    );
  });

  test('handles trailing slash gracefully', () => {
    const paths = resolveCodioPaths({ directory: '/workspace/' });
    expect(paths.guides.endsWith('/.guides')).toBe(true);
  });
});
