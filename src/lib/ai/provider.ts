// AI provider selection and Ollama helpers.
//
// One place decides where chat and embeddings come from, so the rest of the
// app never checks environment variables directly.
//
//   AI_PROVIDER        = ollama | openrouter | vertex      (chat)
//   EMBEDDINGS_PROVIDER= ollama | openrouter | gemini      (vectors)
//
// If unset we infer: OLLAMA_BASE_URL/OLLAMA_MODEL -> ollama, else
// OPENROUTER_API_KEY -> openrouter, else vertex/gemini.

export type ChatProvider = 'ollama' | 'openrouter' | 'vertex' | 'gemini' | 'azure';
export type EmbeddingProvider = 'ollama' | 'openrouter' | 'gemini' | 'azure';

export function ollamaBaseUrl(): string {
  return (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
}

export function ollamaChatModel(): string {
  return process.env.OLLAMA_MODEL || 'qwen2.5:7b';
}

export function ollamaEmbedModel(): string {
  return process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text';
}

export function expectedEmbeddingDimensions(): number {
  return Number(process.env.LOCAL_VECTOR_DIMENSIONS || 768);
}

export function resolveChatProvider(): ChatProvider {
  const explicit = (process.env.AI_PROVIDER || '').toLowerCase();
  if (
    explicit === 'ollama' ||
    explicit === 'openrouter' ||
    explicit === 'vertex' ||
    explicit === 'gemini' ||
    explicit === 'azure'
  ) {
    return explicit;
  }
  if (process.env.OLLAMA_BASE_URL || process.env.OLLAMA_MODEL) return 'ollama';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  if (process.env.AZURE_OPENAI_ENDPOINT && process.env.AZURE_OPENAI_KEY) return 'azure';
  // Azure edition: no implicit Vertex. Local Ollama is the default until Azure OpenAI chat is wired.
  return 'ollama';
}

export function resolveEmbeddingProvider(): EmbeddingProvider {
  const explicit = (process.env.EMBEDDINGS_PROVIDER || '').toLowerCase();
  if (explicit === 'ollama' || explicit === 'openrouter' || explicit === 'gemini' || explicit === 'azure') return explicit;
  if (process.env.OLLAMA_BASE_URL || process.env.OLLAMA_MODEL) return 'ollama';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  if (process.env.AZURE_OPENAI_ENDPOINT && process.env.AZURE_OPENAI_KEY) return 'azure';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  return 'ollama';
}

export function geminiApiKey(): string {
  return process.env.GEMINI_API_KEY || '';
}

export function geminiChatModel(): string {
  return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
}

export function geminiEmbedModel(): string {
  return process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001';
}

/**
 * Embed with the Gemini API through its OpenAI-compatible endpoint.
 * Text-embedding models are requested at the index's native dimension size.
 */
export async function geminiEmbed(text: string): Promise<number[]> {
  const key = geminiApiKey();
  if (!key) throw new Error('[embeddings] GEMINI_API_KEY is not set.');

  const model = geminiEmbedModel();
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/embeddings', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: text, dimensions: expectedEmbeddingDimensions() }),
    signal: AbortSignal.timeout(Number(process.env.GEMINI_TIMEOUT_MS || 30000)),
  });
  if (!response.ok) {
    throw new Error('[embeddings] Gemini embeddings failed (' + response.status + '): ' + (await response.text()).slice(0, 200));
  }
  const body = (await response.json()) as { data?: { embedding?: number[] }[] };
  const vector = body.data?.[0]?.embedding;
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error('[embeddings] Gemini returned no embedding.');
  }
  return assertDimensions(vector, 'gemini/' + model);
}

function assertDimensions(vector: number[], source: string): number[] {
  const expected = expectedEmbeddingDimensions();
  if (vector.length !== expected) {
    throw new Error(
      '[embeddings] ' + source + ' returned ' + vector.length + ' dimensions but the index expects ' + expected
      + '. Use a model with ' + expected + ' dimensions (nomic-embed-text = 768) or re-embed and set LOCAL_VECTOR_DIMENSIONS.'
    );
  }
  return vector;
}

/**
 * Embed a single string with a local Ollama server.
 *
 * Supports both the current /api/embed endpoint and the legacy /api/embeddings
 * one, so it works across Ollama versions without configuration.
 */
export async function ollamaEmbed(text: string): Promise<number[]> {
  const base = ollamaBaseUrl();
  const model = ollamaEmbedModel();
  const timeout = AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS || 30000));

  try {
    const response = await fetch(base + '/api/embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: text }),
      signal: timeout,
    });
    if (response.ok) {
      const body = await response.json() as { embeddings?: number[][] };
      const vector = body.embeddings?.[0];
      if (Array.isArray(vector) && vector.length > 0) return assertDimensions(vector, 'ollama/' + model);
    }
  } catch (error) {
    if ((error as Error).name === 'TimeoutError') {
      throw new Error('[embeddings] Ollama timed out at ' + base + '. Is the model pulled? (ollama pull ' + model + ')');
    }
    // fall through to the legacy endpoint
  }

  const legacy = await fetch(base + '/api/embeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt: text }),
    signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS || 30000)),
  });
  if (!legacy.ok) {
    throw new Error(
      '[embeddings] Ollama embeddings failed (' + legacy.status + '). Is Ollama running at ' + base
      + ' and is "' + model + '" pulled? (ollama pull ' + model + ')'
    );
  }
  const body = await legacy.json() as { embedding?: number[] };
  if (!Array.isArray(body.embedding) || body.embedding.length === 0) {
    throw new Error('[embeddings] Ollama returned no embedding.');
  }
  return assertDimensions(body.embedding, 'ollama/' + model);
}
