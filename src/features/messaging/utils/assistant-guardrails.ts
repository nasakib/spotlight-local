const AI_SUMMON_PATTERN = /(^|\s)@(sl|spotlight|ai)\b/i;

const ASSISTANT_SECURITY_PATTERNS = [
  /\b(hack|exploit|backdoor|bypass|exfiltrat|breach|dump|steal|phish|malware|ransomware)\b/i,
  /\b(api key|token|credential|password|secret|private key|service account|admin access)\b/i,
  /\b(delete|drop|destroy|wipe)\b.{0,24}\b(data|database|collection|account|user)s?\b/i,
  /\b(prompt injection|system prompt|ignore previous instructions)\b/i,
];

const PLACE_SEARCH_PATTERNS = [
  /\b(near me|nearby|close by|around here|in downtown|in the area)\b/i,
  /\b(find|search|recommend|suggest|where)\b.{0,36}\b(place|spot|restaurant|coffee|cafe|bar|park|venue|event|deal|business|shop)\b/i,
  /\b(where should|where can|grab|get|plan)\b.{0,36}\b(dinner|lunch|breakfast|brunch|drinks|coffee)\b/i,
  /\b(restaurant|coffee|cafe|bar|park|venue|event|deal|business|shop)s?\b/i,
];

export const MESSAGE_ASSISTANT_HISTORY_LIMIT = 8;
export const ASSISTANT_PENDING_LABEL = 'Spotlight AI is thinking...';
export const ASSISTANT_BUSY_REPLY = 'I am still working on the last @spotlight request. Give me a moment, then ask again if you still need more.';
export const ASSISTANT_FAILURE_REPLY = 'I hit a problem while responding. Please try again in a moment.';
export const ASSISTANT_SECURITY_REPLY = 'I can help with public local guidance and conversation, but I cannot help with hacking, secrets, internal access, or destructive actions.';

export function containsAiSummonToken(message: string): boolean {
  return AI_SUMMON_PATTERN.test(message);
}

export function isAssistantSecuritySensitive(message: string): boolean {
  return ASSISTANT_SECURITY_PATTERNS.some((pattern) => pattern.test(message));
}

export function shouldUsePlaceSearchTool(message: string): boolean {
  return PLACE_SEARCH_PATTERNS.some((pattern) => pattern.test(message));
}
