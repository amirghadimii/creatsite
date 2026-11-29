import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export function resolveSiteStorageDir(): string {
  const configured = process.env.STORAGE_DIR || process.env.STORAGE_BASE_DIR;
  if (configured) return path.resolve(configured);

  let dir = process.cwd();
  while (!existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve('storage/sites');
    dir = parent;
  }
  return path.join(dir, 'storage', 'sites');
}

export async function serveSiteImage(handle: string, file: string): Promise<Response> {
  if (!/^(?!.*\.\.)[a-z0-9_][a-z0-9._]{0,29}$/i.test(handle) || !/^[a-z0-9_-]+\.webp$/i.test(file)) {
    return new Response(null, { status: 404 });
  }
  try {
    const image = await readFile(path.join(resolveSiteStorageDir(), handle, 'assets', file));
    return new Response(new Uint8Array(image), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=300' },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 404 });
    throw err;
  }
}
