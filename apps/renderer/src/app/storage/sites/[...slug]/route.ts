import { NextRequest, NextResponse } from 'next/server';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { resolveSitesStorageDir } from '../../../../lib/config-loader';

const MIME_MAP: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.css': 'text/css',
  '.js': 'application/javascript',
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  if (!slug || slug.length === 0) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Prevent path traversal
  const rawPath = slug.join('/');
  if (rawPath.includes('..')) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const baseStorageDir = resolveSitesStorageDir();
  const filePath = path.resolve(baseStorageDir, ...slug);

  // Ensure filePath stays within baseStorageDir
  if (!filePath.startsWith(baseStorageDir)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) {
      return new NextResponse('Not Found', { status: 404 });
    }

    const data = await fsp.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';

    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': stat.size.toString(),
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
