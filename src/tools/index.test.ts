import { describe, expect, test } from 'bun:test';
import { tools, create_page, create_assessment, validate_guide } from './index';

describe('tools barrel', () => {
  test('exports three tools', () => {
    expect(tools.create_page).toBeDefined();
    expect(tools.create_assessment).toBeDefined();
    expect(tools.validate_guide).toBeDefined();
  });

  test('each tool has a description', () => {
    expect(typeof create_page.description).toBe('string');
    expect(create_page.description.length).toBeGreaterThan(20);
    expect(typeof create_assessment.description).toBe('string');
    expect(typeof validate_guide.description).toBe('string');
  });

  test('each tool exposes an args schema and execute fn', () => {
    // opencode tool() uses `args` (ZodRawShape), not `parameters`
    expect(create_page.args).toBeDefined();
    expect(typeof create_page.execute).toBe('function');
    expect(create_assessment.args).toBeDefined();
    expect(typeof create_assessment.execute).toBe('function');
    expect(validate_guide.args).toBeDefined();
    expect(typeof validate_guide.execute).toBe('function');
  });
});
