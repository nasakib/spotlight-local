import { NextResponse } from 'next/server';
import { resolveChatProvider, resolveEmbeddingProvider, ollamaBaseUrl, ollamaChatModel, ollamaEmbedModel } from '@/lib/ai/provider';
import { getVectorIndex, getVectorStats, resolveVectorBackend } from '@/lib/vector';
import { resolveMapsProvider } from '@/services/maps';
import { isBlobConfigured } from '@/lib/storage/blob';
import { isAzureOpenAIConfigured } from '@/lib/ai/azure-openai';

export const dynamic = 'force-dynamic';

/**
 * Operational health for the demo edition.
 *
 * Reports which provider each subsystem resolved to, so a failed demo is
 * diagnosable in one request instead of reading logs.
 */
export async function GET() {
  const chat = resolveChatProvider();
  const embeddings = resolveEmbeddingProvider();
  const vector = resolveVectorBackend();
  const maps = resolveMapsProvider();

  let ollama: { reachable: boolean; models?: string[]; error?: string } | undefined;
  if (chat === 'ollama' || embeddings === 'ollama') {
    try {
      const response = await fetch(ollamaBaseUrl() + '/api/tags', { signal: AbortSignal.timeout(2500) });
      const body = await response.json() as { models?: { name: string }[] };
      ollama = { reachable: response.ok, models: (body.models || []).map((m) => m.name) };
    } catch (error) {
      ollama = { reachable: false, error: (error as Error).message };
    }
  }

  const warnings: string[] = [];
  if (ollama && !ollama.reachable) warnings.push('Ollama is not reachable at ' + ollamaBaseUrl());
  const hasModel = (models: string[] | undefined, name: string) =>
    !!models?.some((m) => m === name || m === name + ':latest' || m.startsWith(name + ':'));
  if (ollama?.reachable && chat === 'ollama' && !hasModel(ollama.models, ollamaChatModel())) {
    warnings.push('Chat model not pulled: ollama pull ' + ollamaChatModel());
  }
  if (ollama?.reachable && embeddings === 'ollama' && !hasModel(ollama.models, ollamaEmbedModel())) {
    warnings.push('Embedding model not pulled: ollama pull ' + ollamaEmbedModel());
  }
  if (chat === 'gemini' && !process.env.GEMINI_API_KEY) {
    warnings.push('AI_PROVIDER=gemini but GEMINI_API_KEY is missing');
  }
  if (embeddings === 'gemini' && !process.env.GEMINI_API_KEY) {
    warnings.push('EMBEDDINGS_PROVIDER=gemini but GEMINI_API_KEY is missing');
  }
  if (maps === 'google' && !process.env.GOOGLE_MAPS_API_KEY) {
    warnings.push('MAPS_PROVIDER=google but GOOGLE_MAPS_API_KEY is missing');
  }
  if (maps === 'azure' && !process.env.AZURE_MAPS_KEY) {
    warnings.push('MAPS_PROVIDER=azure but AZURE_MAPS_KEY is missing');
  }

  let vectorStats: unknown = null;
  try {
    vectorStats = await getVectorStats();
    getVectorIndex(); // fail fast if the backend is misconfigured
  } catch (error) {
    warnings.push('Vector backend error: ' + (error as Error).message);
  }

  return NextResponse.json({
    status: warnings.length === 0 ? 'ok' : 'degraded',
    providers: { chat, embeddings, vector, maps },
    azure: {
      mapsKey: Boolean(process.env.AZURE_MAPS_KEY && process.env.AZURE_MAPS_KEY !== 'unset'),
      blob: isBlobConfigured(),
      openai: isAzureOpenAIConfigured(),
    },
    models: chat === 'ollama' || embeddings === 'ollama'
      ? { chat: ollamaChatModel(), embeddings: ollamaEmbedModel() }
      : undefined,
    ollama,
    vector: vectorStats,
    warnings,
    timestamp: new Date().toISOString(),
  });
}
