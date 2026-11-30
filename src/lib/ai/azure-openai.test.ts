import { describe, it, expect, vi, afterEach } from 'vitest';
import { resolveAzureOpenAI, buildDeploymentUrl, isAzureOpenAIConfigured, azureEmbed, azureChat } from './azure-openai';

const config = {
  endpoint: 'https://demo.openai.azure.com',
  key: 'test-key',
  apiVersion: '2024-10-21',
  embedDeployment: 'emb',
  chatDeployment: 'chat',
  dimensions: 4,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Azure OpenAI adapter', () => {
  it('resolves config from env', () => {
    const resolved = resolveAzureOpenAI({
      AZURE_OPENAI_ENDPOINT: 'https://demo.openai.azure.com/',
      AZURE_OPENAI_KEY: 'k',
      LOCAL_VECTOR_DIMENSIONS: '768',
    });
    expect(resolved.endpoint).toBe('https://demo.openai.azure.com');
    expect(resolved.dimensions).toBe(768);
    expect(resolved.apiVersion).toBe('2024-10-21');
  });

  it('builds deployment URLs', () => {
    expect(buildDeploymentUrl(config, 'emb', 'embeddings')).toBe(
      'https://demo.openai.azure.com/openai/deployments/emb/embeddings?api-version=2024-10-21'
    );
    expect(buildDeploymentUrl(config, 'chat', 'chat/completions')).toContain('/deployments/chat/chat/completions');
  });

  it('reports configuration state', () => {
    expect(isAzureOpenAIConfigured({})).toBe(false);
    expect(isAzureOpenAIConfigured({ AZURE_OPENAI_ENDPOINT: 'x', AZURE_OPENAI_KEY: 'y' })).toBe(true);
  });

  it('returns embeddings and enforces the dimension', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ embedding: [0.1, 0.2, 0.3, 0.4] }] }),
      text: async () => '',
    })));

    await expect(azureEmbed('hello', config)).resolves.toEqual([0.1, 0.2, 0.3, 0.4]);

    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ embedding: [1, 2] }] }),
      text: async () => '',
    })));
    await expect(azureEmbed('hello', config)).rejects.toThrow(/dimension/);
  });

  it('returns chat content', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'READY' } }] }),
      text: async () => '',
    })));
    await expect(azureChat([{ role: 'user', content: 'hi' }], {}, config)).resolves.toBe('READY');
  });
});
