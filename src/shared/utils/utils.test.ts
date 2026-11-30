import { describe, it, expect } from 'vitest';
import { sanitizeForAI } from '.';

describe('sanitizeForAI', () => {
  it('should trim leading and trailing whitespace', () => {
    const input = '  hello world  ';
    const expected = 'hello world';
    expect(sanitizeForAI(input)).toBe(expected);
  });

  it('should collapse multiple newlines into a single newline', () => {
    const input = 'hello\n\n\nworld';
    const expected = 'hello\nworld';
    expect(sanitizeForAI(input)).toBe(expected);
  });

  it('should handle a combination of whitespace and newlines', () => {
    const input = '  hello\n\n\nworld  ';
    const expected = 'hello\nworld';
    expect(sanitizeForAI(input)).toBe(expected);
  });

  it('should return an empty string for empty input', () => {
    const input = '';
    expect(sanitizeForAI(input)).toBe('');
  });

  it('should return an empty string for null or undefined input', () => {
    expect(sanitizeForAI(null as unknown as string)).toBe('');
    expect(sanitizeForAI(undefined as unknown as string)).toBe('');
  });

  it('should not change an already sanitized string', () => {
    const input = 'hello\nworld';
    expect(sanitizeForAI(input)).toBe(input);
  });
});

