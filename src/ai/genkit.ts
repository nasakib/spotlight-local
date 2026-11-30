import 'server-only';

import { genkit } from 'genkit';
import { vertexAI } from '@genkit-ai/google-genai';
import { openAICompatible } from '@genkit-ai/compat-oai';
import fs from 'fs';
import path from 'path';
import {
  geminiApiKey,
  geminiChatModel,
  geminiEmbed,
  ollamaBaseUrl,
  ollamaChatModel,
  ollamaEmbed,
  resolveChatProvider,
  resolveEmbeddingProvider,
} from '@/lib/ai/provider';
import {
  azureChat,
  azureEmbed,
  isAzureOpenAIConfigured,
  resolveAzureOpenAI,
} from '@/lib/ai/azure-openai';

// Gracefully handle raw JSON in GOOGLE_APPLICATION_CREDENTIALS (Vertex only).
const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (creds && creds.trim().startsWith('{')) {
  try {
    const tempPath = path.resolve('.temp-service-account.json');
    fs.writeFileSync(tempPath, creds.trim(), 'utf8');
    process.env.GOOGLE_APPLICATION_CREDENTIALS = tempPath;
  } catch (err) {
    console.error('[AI] Failed to write GOOGLE_APPLICATION_CREDENTIALS JSON to temp file:', err);
  }
}

const provider = resolveChatProvider();
const embeddingsProvider = resolveEmbeddingProvider();
const openrouterApiKey = process.env.OPENROUTER_API_KEY;
const googleApiKey = geminiApiKey();

if (provider === 'openrouter' && !openrouterApiKey) {
  throw new Error('AI_PROVIDER=openrouter but OPENROUTER_API_KEY is not set.');
}
if (provider === 'gemini' && !googleApiKey) {
  throw new Error('AI_PROVIDER=gemini but GEMINI_API_KEY is not set.');
}
if (provider === 'azure' && !isAzureOpenAIConfigured()) {
  throw new Error('AI_PROVIDER=azure but AZURE_OPENAI_ENDPOINT/AZURE_OPENAI_KEY are not set.');
}

export const ai = genkit({
  plugins:
    provider === 'ollama'
      ? [
          openAICompatible({
            name: 'ollama',
            // Ollama exposes an OpenAI-compatible surface at /v1.
            baseURL: ollamaBaseUrl() + '/v1',
            apiKey: process.env.OLLAMA_API_KEY || 'ollama',
          }),
        ]
      : provider === 'openrouter'
        ? [
            openAICompatible({
              name: 'openrouter',
              apiKey: openrouterApiKey,
              baseURL: 'https://openrouter.ai/api/v1',
            }),
          ]
        : provider === 'gemini'
          ? [
              openAICompatible({
                name: 'gemini',
                // Gemini exposes an OpenAI-compatible surface; the API key is a Bearer token.
                baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
                apiKey: googleApiKey,
              }),
            ]
          : provider === 'azure'
            ? []
            : [
                vertexAI({
                  location: process.env.VERTEX_LOCATION || 'us-central1',
                }),
              ],
});

// Azure OpenAI needs the api-key header, so it is registered as a native
// Genkit model instead of going through the OpenAI-compatible plugin.
const azureConfig = provider === 'azure' ? resolveAzureOpenAI() : null;
if (azureConfig) {
  ai.defineModel(
    { name: 'azure/' + azureConfig.chatDeployment, label: 'Azure OpenAI ' + azureConfig.chatDeployment },
    async (request) => {
      const messages = request.messages.map((message) => ({
        role: (message.role === 'model' ? 'assistant' : message.role === 'tool' ? 'user' : message.role) as
          | 'system'
          | 'user'
          | 'assistant',
        content: message.content.map((part) => ('text' in part && typeof part.text === 'string' ? part.text : '')).join(''),
      }));
      const text = await azureChat(
        messages,
        {
          temperature: request.config?.temperature,
          maxTokens: request.config?.maxOutputTokens,
        },
        azureConfig
      );
      return { message: { role: 'model' as const, content: [{ text }] } };
    }
  );
}

// Chat model reference for whichever provider is active.
export const GEMINI_FLASH_MODEL =
  provider === 'ollama'
    ? 'ollama/' + ollamaChatModel()
    : provider === 'openrouter'
      ? 'openrouter/' + (process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash')
      : provider === 'gemini'
        ? 'gemini/' + geminiChatModel()
        : provider === 'azure'
          ? 'azure/' + (azureConfig?.chatDeployment || 'gpt-4.1-mini')
          : vertexAI.model(process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash');

export const GEMINI_2_FLASH_MODEL = GEMINI_FLASH_MODEL;

/** Human-readable description used by the /api/health diagnostics endpoint. */
export function describeAiProvider(): string {
  if (provider === 'ollama') return 'ollama:' + ollamaChatModel();
  if (provider === 'openrouter') return 'openrouter:' + (process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash');
  if (provider === 'gemini') return 'gemini:' + geminiChatModel();
  if (provider === 'azure') return 'azure:' + (azureConfig?.chatDeployment || 'gpt-4.1-mini');
  return 'vertex:' + (process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash');
}

// Embedder used by anything that needs vectors through Genkit.
export const EMBEDDER = ai.defineEmbedder(
  {
    name: 'custom-embedder',
  },
  async (input) => {
    if (embeddingsProvider === 'ollama') {
      const embeddings = await Promise.all(
        input.map(async (doc) => {
          const text = typeof doc === 'string' ? doc : doc.text;
          return { embedding: await ollamaEmbed(text) };
        })
      );
      return { embeddings };
    }

    if (embeddingsProvider === 'openrouter') {
      const embeddings = await Promise.all(
        input.map(async (doc) => {
          const text = typeof doc === 'string' ? doc : doc.text;
          const response = await fetch('https://openrouter.ai/api/v1/embeddings', {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + openrouterApiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: process.env.OPENROUTER_EMBED_MODEL || 'google/gemini-embedding-2',
              input: text,
            }),
            signal: AbortSignal.timeout(30000),
          });

          if (!response.ok) {
            throw new Error('OpenRouter embeddings failed: ' + response.status + ' ' + (await response.text()));
          }
          const body = await response.json() as { data?: { embedding?: number[] }[] };
          let embedding = body.data?.[0]?.embedding;
          if (!embedding) throw new Error('Unexpected OpenRouter embeddings response.');
          const expected = Number(process.env.LOCAL_VECTOR_DIMENSIONS || 768);
          if (embedding.length > expected) embedding = embedding.slice(0, expected);
          return { embedding };
        })
      );
      return { embeddings };
    }

    if (embeddingsProvider === 'gemini') {
      const embeddings = await Promise.all(
        input.map(async (doc) => {
          const text = typeof doc === 'string' ? doc : doc.text;
          return { embedding: await geminiEmbed(text) };
        })
      );
      return { embeddings };
    }

    if (embeddingsProvider === 'azure' && isAzureOpenAIConfigured()) {
      const embeddings = await Promise.all(
        input.map(async (doc) => {
          const text = typeof doc === 'string' ? doc : doc.text;
          return { embedding: await azureEmbed(text) };
        })
      );
      return { embeddings };
    }

    // Vertex's typed embedder ids are a closed union; 005 is the 768-dim default.
    const vertexEmbedder = vertexAI.embedder('text-embedding-005');
    const embeddings = await Promise.all(
      input.map(async (doc) => {
        const embedResult = await ai.embed({ embedder: vertexEmbedder, content: doc });
        const embedding = Array.isArray(embedResult)
          ? embedResult[0]?.embedding
          : (embedResult as { embedding?: number[] }).embedding;
        if (!embedding) throw new Error('Vertex returned no embedding.');
        return { embedding };
      })
    );
    return { embeddings };
  }
);
