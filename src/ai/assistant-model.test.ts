import { describe, expect, it, vi } from 'vitest';

vi.mock('./genkit', () => ({
  GEMINI_FLASH_MODEL: { name: 'gemini-2.5-flash' },
  GEMINI_2_FLASH_MODEL: { name: 'gemini-2.0-flash' },
}));

import { GEMINI_2_FLASH_MODEL, GEMINI_FLASH_MODEL } from './genkit';
import { getAssistantModel } from './assistant-model';

describe('getAssistantModel', () => {
  it('uses Gemini 2.5 Flash for direct messages', () => {
    expect(getAssistantModel('dm')).toBe(GEMINI_FLASH_MODEL);
  });

  it('keeps tribe responses on Gemini 2.0 Flash', () => {
    expect(getAssistantModel('tribe')).toBe(GEMINI_2_FLASH_MODEL);
  });
});
