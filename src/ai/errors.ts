const AI_PERMISSION_ERROR_PATTERNS = [
  /aiplatform\.endpoints\.predict/i,
  /permission .* denied/i,
  /403 forbidden/i,
  /unauthenticated/i,
  /could not load the default credentials/i,
  /application default credentials/i,
  /api key not valid/i,
  /missing required authentication credential/i,
  /or it may not exist/i,
  /model .* not found/i,
  /invalid api key/i,
  /quota exceeded/i,
  /billing not enabled/i,
  /RESOURCE_EXHAUSTED/i,
  /credits are depleted/i,
  /api key was reported as leaked/i,
];

export function toUserFacingAiError(error: unknown): string {
  if (!(error instanceof Error) || !error.message) {
    return 'AI recommendations are temporarily unavailable. Please try again shortly.';
  }

  console.error('[AI] Error details:', error.message);

  if (AI_PERMISSION_ERROR_PATTERNS.some((pattern) => pattern.test(error.message))) {
    return 'AI features are unavailable — please check that GEMINI_API_KEY is valid and the model is accessible.';
  }

  return 'AI recommendations are temporarily unavailable. Please try again shortly.';
}

