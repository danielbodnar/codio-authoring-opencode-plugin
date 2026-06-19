import { describe, expect, test } from 'bun:test';
import {
  type AssessmentType,
  generateTaskId,
  isTaskId,
  parseTaskIdType,
} from './taskid';

describe('generateTaskId', () => {
  test.each<AssessmentType>([
    'multiple-choice',
    'code-output-compare',
    'fill-in-the-blanks',
  ])('produces a properly formatted id for %s', (type) => {
    const id = generateTaskId(type);
    expect(id).toMatch(new RegExp(`^${type}-[1-9][0-9]{9}$`));
  });

  test('probeable-question-act produces test- prefix', () => {
    const id = generateTaskId('probeable-question-act');
    expect(id).toMatch(/^test-[1-9][0-9]{9}$/);
  });

  test('produces unique values', () => {
    const ids = Array.from({ length: 100 }, () =>
      generateTaskId('multiple-choice'),
    );
    expect(new Set(ids).size).toBe(100);
  });
});

describe('isTaskId', () => {
  test('accepts well-formed ids of any supported type', () => {
    expect(isTaskId('multiple-choice-1234567890')).toBe(true);
    expect(isTaskId('code-output-compare-9876543210')).toBe(true);
    expect(isTaskId('fill-in-the-blanks-1029384756')).toBe(true);
    expect(isTaskId('test-2438580832')).toBe(true);
  });

  test('rejects leading-zero first digit', () => {
    expect(isTaskId('multiple-choice-0123456789')).toBe(false);
  });

  test('rejects unknown types', () => {
    expect(isTaskId('drag-and-drop-1234567890')).toBe(false);
  });

  test('rejects wrong digit count', () => {
    expect(isTaskId('multiple-choice-123')).toBe(false);
    expect(isTaskId('multiple-choice-12345678901')).toBe(false);
  });
});

describe('parseTaskIdType', () => {
  test('extracts the assessment type from a valid id', () => {
    expect(parseTaskIdType('multiple-choice-1234567890')).toBe('multiple-choice');
    expect(parseTaskIdType('code-output-compare-1234567890')).toBe('code-output-compare');
    expect(parseTaskIdType('fill-in-the-blanks-1234567890')).toBe('fill-in-the-blanks');
  });

  test('reverse-maps test- prefix to probeable-question-act', () => {
    expect(parseTaskIdType('test-2438580832')).toBe('probeable-question-act');
  });

  test('returns null on malformed input', () => {
    expect(parseTaskIdType('not-a-task-id')).toBeNull();
  });
});
