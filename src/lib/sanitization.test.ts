import { describe, it, expect } from 'vitest';
import { sanitizeHtml, trimString, validateAndSanitizeString, sanitizeWithMetadata, userNameSchema, bioSchema } from '../lib/sanitization';
import { z } from 'zod';

describe('sanitization', () => {
  describe('sanitizeHtml', () => {
    it('should remove script tags to prevent XSS', () => {
      const dirty = 'Hello <script>alert("XSS")</script>World';
      const clean = sanitizeHtml(dirty);
      expect(clean).toBe('Hello World');
    });

    it('should safely handle null or undefined', () => {
      expect(sanitizeHtml(null)).toBe('');
      expect(sanitizeHtml(undefined)).toBe('');
    });

    it('should remove dangerous attributes', () => {
      const dirty = '<img src="x" onerror="alert(\'XSS\')">';
      const clean = sanitizeHtml(dirty);
      expect(clean).toBe('<img src="x" />');
    });

    it('should allow safe HTML tags and attributes', () => {
      const dirty = '<b>Hello</b> <em>World</em> <a href="#">Link</a>';
      const clean = sanitizeHtml(dirty);
      expect(clean).toBe('<b>Hello</b> <em>World</em> <a href="#">Link</a>');
    });

    it('should return an empty string for empty input', () => {
      expect(sanitizeHtml('')).toBe('');
    });

    it('should handle plain text without changes', () => {
      const text = 'Just plain text.';
      expect(sanitizeHtml(text)).toBe(text);
    });
  });

  describe('trimString', () => {
    it('should remove leading and trailing whitespace', () => {
      expect(trimString('  hello world  ')).toBe('hello world');
    });

    it('should not affect internal whitespace', () => {
      expect(trimString('hello   world')).toBe('hello   world');
    });

    it('should return an empty string for non-string inputs', () => {
      expect(trimString('   ')).toBe('');
      expect(trimString('')).toBe('');
      expect(trimString(undefined)).toBe('');
      expect(trimString(null)).toBe('');
      expect(trimString(123)).toBe('');
    });
  });

  describe('validateAndSanitizeString', () => {
    it('should trim and sanitize a valid string without a schema', () => {
      const input = '  <script>alert()</script>Hello World  ';
      const result = validateAndSanitizeString(input);
      expect(result).toBe('Hello World');
    });

    it('should throw an error for non-string input', () => {
      expect(() => validateAndSanitizeString(123 as unknown as string)).toThrow('Input must be a string.');
      expect(() => validateAndSanitizeString(null as unknown as string)).toThrow('Input must be a string.');
    });

    it('should validate and sanitize with a provided Zod schema', () => {
      const input = '  <p>Valid Name</p>  ';
      const schema = z.string().min(5).max(20);
      const result = validateAndSanitizeString(input, schema);
      expect(result).toBe('Valid Name');
    });

    it('should throw an error if schema validation fails', () => {
      const input = '  short  ';
      const schema = z.string().min(10);
      expect(() => validateAndSanitizeString(input, schema)).toThrow(z.ZodError);
    });

    it('should work with userNameSchema', () => {
      const input = '  John Doe  ';
      const result = validateAndSanitizeString(input, userNameSchema);
      expect(result).toBe('John Doe');
    });

    it('should throw with invalid characters for userNameSchema', () => {
      const input = 'John@Doe';
      expect(() => validateAndSanitizeString(input, userNameSchema)).toThrow(z.ZodError);
    });

    it('should work with bioSchema and sanitize HTML', () => {
      const input = '  My <b>bio</b> with <script>alert()</script> HTML.  ';
      const result = bioSchema.parse(input); // bioSchema already includes transform for sanitizeHtml
      expect(result).toBe('My <b>bio</b> with  HTML.');
    });
    it('should return metadata describing sanitization results', () => {
      const { original, sanitized, wasModified } = sanitizeWithMetadata('  <b>hello</b>  ');
      expect(original).toBe('  <b>hello</b>  ');
      expect(sanitized).toBe('hello');
      expect(wasModified).toBe(true);
    });

    it('should propagate schema validation in metadata helper', () => {
      expect(() => sanitizeWithMetadata('bad', z.string().min(10))).toThrow(z.ZodError);
    });
  });
});

