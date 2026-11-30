/**
 * Cryptographic utilities for client-side encryption using the Web Crypto API.
 */

// Derives a cryptographic key from a password string using PBKDF2
export async function deriveKey(password: string, salt: BufferSource): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a Blob (e.g., an audio file) using a password.
 * Returns a new Blob containing the salt, IV, and the encrypted data.
 */
export async function encryptBlob(blob: Blob, password: string): Promise<Blob> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  
  const key = await deriveKey(password, salt);
  
  const arrayBuffer = await blob.arrayBuffer();
  
  const encryptedContent = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    key,
    arrayBuffer
  );

  // Combine Salt, IV, and Ciphertext into a single buffer
  // Layout: [Salt (16 bytes)] [IV (12 bytes)] [Ciphertext]
  const encryptedBuffer = new Uint8Array(salt.length + iv.length + encryptedContent.byteLength);
  encryptedBuffer.set(salt, 0);
  encryptedBuffer.set(iv, salt.length);
  encryptedBuffer.set(new Uint8Array(encryptedContent), salt.length + iv.length);

  // Return as a binary Blob
  return new Blob([encryptedBuffer], { type: 'application/octet-stream' });
}

/**
 * Decrypts a previously encrypted Blob using a password.
 * Restores the original Blob with the specified mimeType.
 */
export async function decryptBlob(encryptedBlob: Blob, password: string, originalMimeType: string = 'audio/webm'): Promise<Blob> {
  const arrayBuffer = await encryptedBlob.arrayBuffer();
  const encryptedBytes = new Uint8Array(arrayBuffer);

  // Extract Salt and IV
  const salt = encryptedBytes.slice(0, 16);
  const iv = encryptedBytes.slice(16, 28);
  const ciphertext = encryptedBytes.slice(28);

  const key = await deriveKey(password, salt);

  const decryptedContent = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    key,
    ciphertext
  );

  return new Blob([decryptedContent], { type: originalMimeType });
}

