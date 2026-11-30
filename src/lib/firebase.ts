import { getAuth } from 'firebase/auth';
import type { FirebaseStorage } from 'firebase/storage';

/**
 * Uploads a file to the Azure Blob media container through /api/media/upload.
 *
 * The signature is unchanged from the Firebase Storage implementation so every
 * existing call site keeps working; the `storage` argument is now unused and is
 * only kept for source compatibility.
 */
export async function uploadFile(_storage: FirebaseStorage | null, file: File, path: string): Promise<string> {
  if (!file) {
    throw new Error('No file provided for upload.');
  }

  const user = getAuth().currentUser;
  if (!user) {
    throw new Error('Please sign in to upload media.');
  }

  const token = await user.getIdToken();
  const body = new FormData();
  body.append('file', file);
  body.append('path', path);

  let response: Response;
  try {
    response = await fetch('/api/media/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body,
    });
  } catch {
    throw new Error('Network error during upload. Please check your connection and try again.');
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || 'Upload failed (' + response.status + ').');
  }

  const payload = (await response.json()) as { url?: string };
  if (!payload.url) {
    throw new Error('Upload succeeded but no URL was returned.');
  }
  return payload.url;
}
