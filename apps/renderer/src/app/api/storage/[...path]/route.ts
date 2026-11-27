/**
 * /api/storage/[...path] — serves local WebP assets from the monorepo storage/ directory.
 * Maps /storage/sites/{handle}/assets/foo.webp → <repo-root>/storage/sites/{handle}/assets/foo.webp
 */
import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';

// monorepo root is two levels up from apps/renderer/
const REPO_ROOT = path.resolve(process.cwd(), '..', '..');
const STORAGE_ROOT = path.join(REPO_ROOT, 'storage');

const MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path: segments } = await params;

  if (!segments || segments.length === 0) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Prevent path traversal
  const joined = segments.join('/');
  if (joined.includes('..')) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const filePath = path.join(STORAGE_ROOT, joined);

  // Ensure the resolved path is still within STORAGE_ROOT
  if (!filePath.startsWith(STORAGE_ROOT)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const buffer = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] ?? 'application/octet-stream';

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      return new NextResponse('Not Found', { status: 404 });
    }
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
