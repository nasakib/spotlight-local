import { GEMINI_2_FLASH_MODEL, GEMINI_FLASH_MODEL } from './genkit';

export type AssistantResponseMode = 'tribe' | 'dm';

export function getAssistantModel(mode: AssistantResponseMode) {
  return mode === 'dm' ? GEMINI_FLASH_MODEL : GEMINI_2_FLASH_MODEL;
}
