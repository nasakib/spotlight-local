import { describe, it, expect } from 'vitest';
import { resolveBlobConfig, assertSafeBlobPath, buildBlobUrl } from './blob';

describe('Azure Blob adapter', () => {
  it('parses a container SAS URL', () => {
    const config = resolveBlobConfig({
      AZURE_BLOB_CONTAINER_SAS_URL: 'https://acct.blob.core.windows.net/media/?sv=2024&sig=abc',
    });
    expect(config.baseUrl).toBe('https://acct.blob.core.windows.net/media');
    expect(config.sas).toBe('?sv=2024&sig=abc');
  });

  it('builds from account + container + sas', () => {
    const config = resolveBlobConfig({
      AZURE_STORAGE_ACCOUNT: 'acct',
      AZURE_STORAGE_CONTAINER: 'media',
      AZURE_STORAGE_SAS: 'sv=1&sig=x',
    });
    expect(config.baseUrl).toBe('https://acct.blob.core.windows.net/media');
    expect(config.sas).toBe('?sv=1&sig=x');
  });

  it('rejects traversal and normalises separators', () => {
    expect(assertSafeBlobPath('/post_images/a b.jpg')).toBe('post_images/a%20b.jpg');
    expect(assertSafeBlobPath('a\\b.png')).toBe('a/b.png');
    expect(() => assertSafeBlobPath('../secret.txt')).toThrow(/Invalid blob path/);
    expect(() => assertSafeBlobPath('a//b.png')).toThrow(/Invalid blob path/);
  });

  it('appends the SAS only to the request URL', () => {
    const config = { baseUrl: 'https://acct.blob.core.windows.net/media', sas: '?sig=x' };
    expect(buildBlobUrl('a/b.png', config)).toBe('https://acct.blob.core.windows.net/media/a/b.png?sig=x');
  });

  it('throws a helpful error when unconfigured', () => {
    expect(() => resolveBlobConfig({})).toThrow(/not configured/);
  });
});
