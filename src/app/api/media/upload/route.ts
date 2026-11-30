import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { assertSafeBlobPath, isBlobConfigured, uploadBlob } from '@/lib/storage/blob';
import { verifyIdToken } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 50 * 1024 * 1024;

export async function POST(request: Request) {
  if (!isBlobConfigured()) {
    return NextResponse.json({ error: 'Media storage is not configured.' }, { status: 503 });
  }

  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  let uid: string;
  try {
    uid = (await verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json({ error: 'Sign in to upload media.' }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File is larger than 50MB.' }, { status: 413 });
  }
  const type = file.type || 'application/octet-stream';
  if (!/^(image|video|audio)\//.test(type)) {
    return NextResponse.json({ error: 'Only image, video and audio files are accepted.' }, { status: 415 });
  }

  const rawFolder = String(form.get('path') || 'uploads').replace(/[^a-zA-Z0-9/_-]/g, '');
  const folder = rawFolder.split('/').filter(Boolean).slice(0, 4).join('/') || 'uploads';
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
  const blobPath = assertSafeBlobPath(folder + '/' + uid + '/' + randomUUID() + '.' + ext);

  try {
    const url = await uploadBlob(blobPath, await file.arrayBuffer(), type);
    return NextResponse.json({ url });
  } catch (error) {
    console.error('[media] upload failed:', error);
    return NextResponse.json({ error: 'Upload failed.' }, { status: 502 });
  }
}
