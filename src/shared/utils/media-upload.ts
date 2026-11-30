'use client';

import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { FirebaseStorage } from 'firebase/storage';

const DEFAULT_PREVIEW_SIZE = '200x200';
const DEFAULT_EXPANDED_SIZE = '800x800';
const RESIZED_IMAGES_PATH = 'thumbs';

/**
 * Detect media type from a File object.
 */
export function getMediaType(file: File): 'image' | 'video' | 'audio' | 'unknown' {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'unknown';
}

function buildResizedObjectPath(objectPath: string, sizeSuffix: string, resizedImagesPath: string): string {
  const pathSegments = objectPath.split('/').filter(Boolean);
  if (pathSegments.length === 0) {
    return objectPath;
  }

  const filename = pathSegments.pop();
  if (!filename) {
    return objectPath;
  }

  const extensionIndex = filename.lastIndexOf('.');
  if (extensionIndex <= 0) {
    return objectPath;
  }

  const directorySegments = [...pathSegments];
  if (resizedImagesPath && directorySegments[directorySegments.length - 1] !== resizedImagesPath) {
    directorySegments.push(resizedImagesPath);
  }

  const baseName = filename.slice(0, extensionIndex).replace(/_\d+x\d+$/, '');
  const extension = filename.slice(extensionIndex);

  return [...directorySegments, `${baseName}_${sizeSuffix}${extension}`].join('/');
}

function getWidthDescriptor(sizeSuffix: string): number | null {
  const [width] = sizeSuffix.split('x');
  const parsedWidth = Number.parseInt(width || '', 10);
  return Number.isFinite(parsedWidth) && parsedWidth > 0 ? parsedWidth : null;
}

function extractBucketAndPath(parsedUrl: URL): { bucket: string; objectPath: string } | null {
  if (parsedUrl.hostname === 'firebasestorage.googleapis.com') {
    // Pattern: /v0/b/<bucket>/o/<encoded-path>
    const match = parsedUrl.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (!match) return null;
    return { bucket: match[1], objectPath: decodeURIComponent(match[2]) };
  }

  if (parsedUrl.hostname === 'storage.googleapis.com') {
    const segments = parsedUrl.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;
    const [bucket, ...rest] = segments;
    return { bucket, objectPath: rest.map(decodeURIComponent).join('/') };
  }

  return null;
}

/**
 * Rewrites a Firebase Storage URL to point at a resized variant produced by
 * the `storage-resize-images` extension.
 *
 * Because the extension is configured with `MAKE_PUBLIC=true` AND
 * `REGENERATE_TOKEN=true`, the resized files have brand-new download tokens
 * that we cannot derive from the original URL. We therefore emit the public
 * `https://storage.googleapis.com/<bucket>/<path>` pattern, which doesn't
 * require a token at all.
 */
export function getOptimizedMediaUrl(
  url: string,
  sizeSuffix: string = DEFAULT_EXPANDED_SIZE,
  resizedImagesPath: string = RESIZED_IMAGES_PATH
): string {
  if (!url) {
    return url;
  }

  try {
    const parsedUrl = new URL(url);
    const extracted = extractBucketAndPath(parsedUrl);
    if (!extracted) {
      return url;
    }

    const resizedObjectPath = buildResizedObjectPath(extracted.objectPath, sizeSuffix, resizedImagesPath);
    const encodedPath = resizedObjectPath
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    return `https://storage.googleapis.com/${extracted.bucket}/${encodedPath}`;
  } catch {
    return url;
  }
}

export function getPreviewMediaUrl(url: string): string {
  return getOptimizedMediaUrl(url, DEFAULT_PREVIEW_SIZE);
}

export function getExpandedMediaUrl(url: string): string {
  return getOptimizedMediaUrl(url, DEFAULT_EXPANDED_SIZE);
}

export function getResponsiveMediaSrcSet(
  url: string,
  sizeSuffixes: string[] = [DEFAULT_PREVIEW_SIZE, DEFAULT_EXPANDED_SIZE]
): string | undefined {
  const srcSet = sizeSuffixes
    .map((sizeSuffix) => {
      const width = getWidthDescriptor(sizeSuffix);
      if (!width) {
        return null;
      }

      return `${getOptimizedMediaUrl(url, sizeSuffix)} ${width}w`;
    })
    .filter((value): value is string => Boolean(value));

  return srcSet.length > 0 ? srcSet.join(', ') : undefined;
}

/**
 * Upload a media file to Firebase Storage.
 * Returns the public download URL.
 */
export async function uploadChatMedia(
  storage: FirebaseStorage,
  threadId: string,
  file: File
): Promise<string> {
  const timestamp = Date.now();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `chat-media/${threadId}/${timestamp}_${safeName}`;

  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, {
    contentType: file.type,
  });

  const downloadUrl = await getDownloadURL(storageRef);
  return downloadUrl;
}

