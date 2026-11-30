// Azure OpenAI adapter (REST, no SDK).
//
// Config:
//   AZURE_OPENAI_ENDPOINT
//   AZURE_OPENAI_KEY
//   AZURE_OPENAI_EMBED_DEPLOYMENT   (deployment name, not model id)
//   AZURE_OPENAI_CHAT_DEPLOYMENT
//   AZURE_OPENAI_API_VERSION
//
// Embeddings are requested at 768 dimensions by default so they fit the local
// index; text-embedding-3-* support the dimensions parameter.

export interface AzureOpenAIConfig {
  endpoint: string;
  key: string;
  apiVersion: string;
  embedDeployment: string;
  chatDeployment: string;
  dimensions: number;
}

export function resolveAzureOpenAI(env: Record<string, string | undefined> = process.env): AzureOpenAIConfig {
  const endpoint = env.AZURE_OPENAI_ENDPOINT;
  const key = env.AZURE_OPENAI_KEY;
  if (!endpoint || !key) {
    throw new Error('Azure OpenAI is not configured. Set AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_KEY.');
  }
  return {
    endpoint: endpoint.replace(/\/+$/, ''),
    key,
    apiVersion: env.AZURE_OPENAI_API_VERSION || '2024-10-21',
    embedDeployment: env.AZURE_OPENAI_EMBED_DEPLOYMENT || 'text-embedding-3-small',
    chatDeployment: env.AZURE_OPENAI_CHAT_DEPLOYMENT || 'gpt-4o-mini',
    dimensions: Number(env.LOCAL_VECTOR_DIMENSIONS || 768),
  };
}

export function buildDeploymentUrl(
  config: AzureOpenAIConfig,
  deployment: string,
  operation: 'chat/completions' | 'embeddings'
): string {
  return config.endpoint + '/openai/deployments/' + encodeURIComponent(deployment) + '/' + operation
    + '?api-version=' + encodeURIComponent(config.apiVersion);
}

export function isAzureOpenAIConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.AZURE_OPENAI_ENDPOINT && env.AZURE_OPENAI_KEY);
}

async function azurePost(url: string, key: string, body: unknown): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Number(process.env.AZURE_OPENAI_TIMEOUT_MS || 60000)),
  });
}

export async function azureEmbed(text: string, config: AzureOpenAIConfig = resolveAzureOpenAI()): Promise<number[]> {
  const url = buildDeploymentUrl(config, config.embedDeployment, 'embeddings');
  const response = await azurePost(url, config.key, { input: text, dimensions: config.dimensions });
  if (!response.ok) {
    throw new Error('Azure OpenAI embeddings failed (' + response.status + '): ' + (await response.text()).slice(0, 200));
  }
  const body = await response.json() as { data?: { embedding?: number[] }[] };
  const vector = body.data?.[0]?.embedding;
  if (!vector) throw new Error('Azure OpenAI returned no embedding.');
  if (vector.length !== config.dimensions) {
    throw new Error(
      'Azure embedding dimension ' + vector.length + ' does not match index dimension ' + config.dimensions
      + '. Set AZURE_OPENAI_EMBED_DEPLOYMENT to a model that supports dimensions, or re-index.'
    );
  }
  return vector;
}

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export async function azureChat(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
  config: AzureOpenAIConfig = resolveAzureOpenAI()
): Promise<string> {
  const url = buildDeploymentUrl(config, config.chatDeployment, 'chat/completions');
  const response = await azurePost(url, config.key, {
    messages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens,
  });
  if (!response.ok) {
    throw new Error('Azure OpenAI chat failed (' + response.status + '): ' + (await response.text()).slice(0, 200));
  }
  const body = await response.json() as { choices?: { message?: { content?: string } }[] };
  return body.choices?.[0]?.message?.content || '';
}
