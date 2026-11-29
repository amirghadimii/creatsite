import { serveSiteImage } from '@instasite/crawler/dist/site-storage.js';

export async function GET(_request: Request, { params }: { params: Promise<{ handle: string; file: string }> }) {
  const { handle, file } = await params;
  return serveSiteImage(handle, file);
}
