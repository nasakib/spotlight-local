import { describe, expect, it } from 'vitest';

import { getExpandedMediaUrl, getOptimizedMediaUrl, getPreviewMediaUrl, getResponsiveMediaSrcSet } from './media-upload';

describe('media-upload URL helpers', () => {
  it('rewrites Firebase download URLs to the configured thumbs path using the public URL pattern', () => {
    const originalUrl = 'https://firebasestorage.googleapis.com/v0/b/demo-bucket/o/chat-media%2Fthread-1%2Fphoto.png?alt=media&token=abc';

    expect(getPreviewMediaUrl(originalUrl)).toBe(
      'https://storage.googleapis.com/demo-bucket/chat-media/thread-1/thumbs/photo_200x200.png'
    );
    expect(getExpandedMediaUrl(originalUrl)).toBe(
      'https://storage.googleapis.com/demo-bucket/chat-media/thread-1/thumbs/photo_800x800.png'
    );
  });

  it('replaces an existing size suffix instead of stacking it', () => {
    const resizedUrl = 'https://firebasestorage.googleapis.com/v0/b/demo-bucket/o/post_images%2Fuser-1%2Fthumbs%2Fphoto_200x200.webp?alt=media&token=def';

    expect(getOptimizedMediaUrl(resizedUrl, '800x800')).toBe(
      'https://storage.googleapis.com/demo-bucket/post_images/user-1/thumbs/photo_800x800.webp'
    );
  });

  it('builds a responsive srcset from the preview and expanded sizes', () => {
    const originalUrl = 'https://firebasestorage.googleapis.com/v0/b/demo-bucket/o/post_images%2Fuser-1%2Fphoto.jpg?alt=media&token=ghi';

    expect(getResponsiveMediaSrcSet(originalUrl)).toBe(
      'https://storage.googleapis.com/demo-bucket/post_images/user-1/thumbs/photo_200x200.jpg 200w, https://storage.googleapis.com/demo-bucket/post_images/user-1/thumbs/photo_800x800.jpg 800w'
    );
  });

  it('handles the public storage.googleapis.com URL pattern', () => {
    const publicUrl = 'https://storage.googleapis.com/demo-bucket/post_images/user-1/photo.jpg';

    expect(getPreviewMediaUrl(publicUrl)).toBe(
      'https://storage.googleapis.com/demo-bucket/post_images/user-1/thumbs/photo_200x200.jpg'
    );
  });
});
