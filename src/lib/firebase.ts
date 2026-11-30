import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { FirebaseStorage } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';

/**
 * Uploads a file to Firebase Storage.
 * This function can be called from Server Actions.
 * @param storage The Firebase Storage instance (passed from the client).
 * @param file The file to upload.
 * @param path The path in the storage bucket to upload the file to (e.g., 'user_uploads/images').
 * @returns The public URL of the uploaded file.
 */
export async function uploadFile(storage: FirebaseStorage, file: File, path: string): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized. Check your firebase-client.ts configuration.');
  }
  if (!file) {
    throw new Error('No file provided for upload.');
  }
  
  const fileExtension = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const uniqueFileName = `${uuidv4()}.${fileExtension}`;
  const storageRef = ref(storage, `${path}/${uniqueFileName}`);

  try {
    // Explicitly set contentType — critical for mobile browsers (iOS Safari,
    // Chrome Android) where the default may be empty or application/octet-stream,
    // causing Firebase Storage to reject the upload.
    const snapshot = await uploadBytes(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
    });
    const downloadURL = await getDownloadURL(snapshot.ref);
    return downloadURL;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to upload file.';
    // Surface actionable info for common mobile failures
    if (msg.includes('storage/unauthorized') || msg.includes('403')) {
      throw new Error('Storage permission denied. Please sign out and sign back in, then try again.');
    }
    if (msg.includes('storage/canceled')) {
      throw new Error('Upload was cancelled. Please try again.');
    }
    if (msg.includes('storage/retry-limit-exceeded') || msg.includes('ERR_NETWORK')) {
      throw new Error('Network error during upload. Please check your connection and try again.');
    }
    throw new Error(msg);
  }
}
