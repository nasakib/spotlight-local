import { GoogleGenerativeAI } from '@google/generative-ai';
import { ollamaEmbed, resolveEmbeddingProvider } from '@/lib/ai/provider';
import { azureEmbed } from '@/lib/ai/azure-openai';

/**
 * Turn text into a vector using whichever provider is configured.
 * Order: ollama (local, default) -> openrouter -> gemini.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const provider = resolveEmbeddingProvider();

  if (provider === 'ollama') {
    return ollamaEmbed(text);
  }

  if (provider === 'azure') {
    return azureEmbed(text);
  }

  if (provider === 'openrouter') {
    const key = process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY;
    if (!key) throw new Error('EMBEDDINGS_PROVIDER=openrouter but OPENROUTER_API_KEY is not set.');
    const response = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: process.env.OPENROUTER_EMBED_MODEL || 'google/gemini-embedding-2', input: text }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      throw new Error('OpenRouter embeddings failed: ' + response.status + ' ' + (await response.text()));
    }
    const body = await response.json() as { data?: { embedding?: number[] }[] };
    const vector = body.data?.[0]?.embedding;
    if (!vector) throw new Error('OpenRouter returned no embedding.');
    const expected = Number(process.env.LOCAL_VECTOR_DIMENSIONS || 768);
    return vector.length > expected ? vector.slice(0, expected) : vector;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set (EMBEDDINGS_PROVIDER=gemini).');
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: process.env.GEMINI_EMBED_MODEL || 'text-embedding-004' });
  const result = await model.embedContent(text);
  return result.embedding.values;
}
