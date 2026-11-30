const ENCRYPTION_PREFIX = 'enc:v1:';

function getEncryptionKeyMaterials(): string[] {
  const rawPrimary = process.env.NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY || process.env.MESSAGE_CONTENT_ENCRYPTION_KEY || '';
  const rawFallbacks = process.env.NEXT_PUBLIC_PREVIOUS_MESSAGE_CONTENT_ENCRYPTION_KEYS || process.env.PREVIOUS_MESSAGE_CONTENT_ENCRYPTION_KEYS || '';
  
  const cleanKey = (k: string) => k.replace(/["']/g, '').trim();
  const primaryKey = cleanKey(rawPrimary);
  const fallbacks = rawFallbacks.split(',').map(cleanKey).filter(k => k.length > 0);
  
  const keys = [primaryKey, ...fallbacks].filter(k => k.length > 0);
  return keys;
}

function toBase64(bytes: Uint8Array): string {
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return window.btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function fromBase64(value: string): Uint8Array {
  if (typeof window !== 'undefined' && typeof window.atob === 'function') {
    const binary = window.atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(value, 'base64'));
}

async function deriveAesKey(keyMaterial: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(keyMaterial),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: encoder.encode('spotlight-message-encryption'),
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptMessageContent(plainText: string): Promise<string> {
  const keyMaterials = getEncryptionKeyMaterials();
  const primaryKeyMaterial = keyMaterials.length > 0 ? keyMaterials[0] : null;
  
  if (!primaryKeyMaterial || !plainText) return plainText;

  const key = await deriveAesKey(primaryKeyMaterial);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plainText);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const payload = `${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
  return `${ENCRYPTION_PREFIX}${payload}`;
}

export async function decryptMessageContent(cipherText: string): Promise<string> {
  const keyMaterials = getEncryptionKeyMaterials();
  console.log("Decrypting message. Keys available:", keyMaterials.length, "First key starts with:", keyMaterials[0]?.substring(0, 5));
  
  if (keyMaterials.length === 0 || !cipherText || !cipherText.startsWith(ENCRYPTION_PREFIX)) {
    console.log("Decryption skipped. keyMaterials.length:", keyMaterials.length, "isEncrypted:", cipherText?.startsWith(ENCRYPTION_PREFIX));
    return cipherText;
  }

  const rawPayload = cipherText.slice(ENCRYPTION_PREFIX.length);
  const [ivPart, dataPart] = rawPayload.split('.');
  if (!ivPart || !dataPart) return cipherText;

  const iv = fromBase64(ivPart);
  const encryptedBytes = fromBase64(dataPart);

  // Try each key sequentially
  for (const keyMaterial of keyMaterials) {
    try {
      const key = await deriveAesKey(keyMaterial);
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        encryptedBytes as BufferSource
      );
      return new TextDecoder().decode(plain);
    } catch (e) {
      console.error('Decryption error for key:', keyMaterial, e);
      // Ignore decryption error and try the next key
    }
  }

  // If all keys fail, mask it to avoid displaying the raw cipher text
  return '[Encrypted Content]';
}

export function isEncryptedContent(value: string | undefined | null): boolean {
  return !!value && value.startsWith(ENCRYPTION_PREFIX);
}

