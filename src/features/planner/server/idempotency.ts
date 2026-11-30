const processedKeys = new Set<string>();

export function recordKey(key: string): boolean {
  if (processedKeys.has(key)) return false;
  processedKeys.add(key);
  return true;
}

