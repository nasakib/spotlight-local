import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';

// Mock the module under test
import { checkEnvVars } from '../../../scripts/check-env.mjs';

describe('check-env.mjs', () => {
  let consoleWarnSpy;
  let consoleLogSpy;
  let originalEnv;

  beforeEach(() => {
    // Spy on console.warn and console.log
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    // Store original process.env
    originalEnv = process.env;
    process.env = { ...originalEnv }; // Create a writable copy
  });

  afterEach(() => {
    // Restore console and process.env
    consoleWarnSpy.mockRestore();
    consoleLogSpy.mockRestore();
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('should warn about missing environment variables', () => {
    // Mock .env.example content
    vi.spyOn(fs, 'readFileSync').mockReturnValueOnce('VAR1=value1\nVAR2=value2\n#COMMENT\nVAR3=');

    // Ensure VAR1 and VAR3 are set, but VAR2 is missing
    process.env.VAR1 = 'test_value1';
    process.env.VAR3 = 'test_value3';
    delete process.env.VAR2;

    checkEnvVars(); // Call the function directly

    expect(consoleWarnSpy).toHaveBeenCalledWith('Warning: Missing required environment variables:');
    expect(consoleWarnSpy).toHaveBeenCalledWith('- VAR2');
    expect(consoleWarnSpy).toHaveBeenCalledTimes(2); // One for the header, one for VAR2
    expect(consoleLogSpy).not.toHaveBeenCalled();
  });

  it('should report all environment variables are set', () => {
    // Mock .env.example content
    vi.spyOn(fs, 'readFileSync').mockReturnValueOnce('VAR1=value1\nVAR2=value2');

    // Set all required variables
    process.env.VAR1 = 'test_value1';
    process.env.VAR2 = 'test_value2';

    checkEnvVars(); // Call the function directly

    expect(consoleLogSpy).toHaveBeenCalledWith('All required environment variables are set.');
    expect(consoleWarnSpy).not.toHaveBeenCalled();
  });

  it('should handle empty .env.example gracefully', () => {
    // Mock empty .env.example content
    vi.spyOn(fs, 'readFileSync').mockReturnValueOnce('');

    checkEnvVars(); // Call the function directly

    expect(consoleLogSpy).toHaveBeenCalledWith('No .env.example found or no variables listed — skipping env check.');
    expect(consoleWarnSpy).not.toHaveBeenCalled();
  });

  it('should ignore comments and empty lines in .env.example', () => {
    // Mock .env.example with comments and empty lines
    vi.spyOn(fs, 'readFileSync').mockReturnValueOnce('# Comment\n\nVAR_A=val_a\n  \nVAR_B=val_b');

    process.env.VAR_A = 'set';
    process.env.VAR_B = 'set';

    checkEnvVars(); // Call the function directly

    expect(consoleLogSpy).toHaveBeenCalledWith('All required environment variables are set.');
    expect(consoleWarnSpy).not.toHaveBeenCalled();
  });

  it('should warn about multiple missing environment variables', () => {
    // Mock .env.example content
    vi.spyOn(fs, 'readFileSync').mockReturnValueOnce('VAR1=value1\nVAR2=value2\nVAR3=value3');

    // Ensure VAR1 is set, but VAR2 and VAR3 are missing
    process.env.VAR1 = 'test_value1';
    delete process.env.VAR2;
    delete process.env.VAR3;

    checkEnvVars(); // Call the function directly

    expect(consoleWarnSpy).toHaveBeenCalledWith('Warning: Missing required environment variables:');
    expect(consoleWarnSpy).toHaveBeenCalledWith('- VAR2');
    expect(consoleWarnSpy).toHaveBeenCalledWith('- VAR3');
    expect(consoleWarnSpy).toHaveBeenCalledTimes(3);
    expect(consoleLogSpy).not.toHaveBeenCalled();
  });
});