// Azure Blob Storage adapter.
//
// Dependency-free: uses the container's SAS URL and plain fetch, so the app
// does not pull @azure/storage-blob into the bundle.
//
// Config (either form):
//   AZURE_BLOB_CONTAINER_SAS_URL
//   AZURE_STORAGE_ACCOUNT + AZURE_STORAGE_CONTAINER + AZURE_STORAGE_SAS

export interface BlobConfig {
  baseUrl: string;
  sas: string;
}

export function resolveBlobConfig(env: Record<string, string | undefined> = process.env): BlobConfig {
  const containerSas = env.AZURE_BLOB_CONTAINER_SAS_URL;
  if (containerSas && containerSas !== 'unset') {
    const [base, query] = containerSas.split('?');
    return { baseUrl: base.replace(/\/+$/, ''), sas: query ? '?' + query : '' };
  }

  const account = env.AZURE_STORAGE_ACCOUNT;
  const container = env.AZURE_STORAGE_CONTAINER;
  const sas = env.AZURE_STORAGE_SAS;
  if (account && container) {
    return {
      baseUrl: 'https://' + account + '.blob.core.windows.net/' + container,
      sas: sas ? (sas.startsWith('?') ? sas : '?' + sas) : '',
    };
  }

  throw new Error(
    'Blob storage is not configured. Set AZURE_BLOB_CONTAINER_SAS_URL, or AZURE_STORAGE_ACCOUNT + AZURE_STORAGE_CONTAINER + AZURE_STORAGE_SAS.'
  );
}

/** Reject traversal and absolute paths before they reach a URL. */
export function assertSafeBlobPath(blobPath: string): string {
  const normalized = blobPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('//')) {
    throw new Error('Invalid blob path: ' + blobPath);
  }
  return normalized.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

export function buildBlobUrl(blobPath: string, config: BlobConfig = resolveBlobConfig()): string {
  return config.baseUrl + '/' + assertSafeBlobPath(blobPath) + config.sas;
}

export async function uploadBlob(
  blobPath: string,
  body: BodyInit,
  contentType = 'application/octet-stream',
  config: BlobConfig = resolveBlobConfig()
): Promise<string> {
  const url = buildBlobUrl(blobPath, config);
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'x-ms-blob-type': 'BlockBlob',
      'x-ms-version': '2023-11-03',
      'Content-Type': contentType,
    },
    body,
  });
  if (!response.ok) {
    throw new Error('Blob upload failed (' + response.status + '): ' + (await response.text()).slice(0, 200));
  }
  return url.split('?')[0];
}

export async function deleteBlob(
  blobPath: string,
  config: BlobConfig = resolveBlobConfig()
): Promise<void> {
  const response = await fetch(buildBlobUrl(blobPath, config), {
    method: 'DELETE',
    headers: { 'x-ms-version': '2023-11-03' },
  });
  if (!response.ok && response.status !== 404) {
    throw new Error('Blob delete failed (' + response.status + ').');
  }
}

export function isBlobConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean((env.AZURE_BLOB_CONTAINER_SAS_URL && env.AZURE_BLOB_CONTAINER_SAS_URL !== 'unset') || (env.AZURE_STORAGE_ACCOUNT && env.AZURE_STORAGE_CONTAINER));
}
