import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs';
import { logger } from '@instasite/shared';
import { store } from '../../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../../lib/auth';

function resolveStorageBaseDir(): string {
  if (process.env.STORAGE_BASE_DIR) return path.resolve(process.env.STORAGE_BASE_DIR);
  let dir = process.cwd();
  for (let i = 0; i < 4; i++) {
    const candidate = path.join(dir, 'storage', 'sites');
    if (fs.existsSync(candidate) || fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(process.cwd(), 'storage/sites');
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const corsHeaders = getCorsHeaders(request);
  const { id } = await params;
  const auth = getAuthSession(request);

  if (!auth) {
    return NextResponse.json(
      { error: 'احراز هویت الزامی است.' },
      { status: 401, headers: corsHeaders }
    );
  }

  const project = store.getProject(id);
  if (!project) {
    return NextResponse.json(
      { error: 'سایت مورد نظر یافت نشد.' },
      { status: 404, headers: corsHeaders }
    );
  }

  if (project.ownerUserId && project.ownerUserId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما دسترسی انتشار این سایت را ندارید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  const publishedAt = new Date().toISOString();
  const subdomain = project.publish?.subdomain || project.business?.handle || id;

  project.publish = {
    mode: project.publish?.mode || 'subdomain',
    subdomain,
    customDomain: project.publish?.customDomain || null,
    ownerPhone: project.publish?.ownerPhone || auth.user.phone,
    consentAcceptedAt: project.publish?.consentAcceptedAt || publishedAt,
    status: 'live',
    publishedAt,
    publicUrl: `https://${subdomain}.pwacreat.ir`,
  };
  project.updatedAt = publishedAt;

  // 1. Update in SQLite store
  store.saveProject(project, auth.user.id);

  // 2. Sync to disk site-config.json so renderer serves published state
  const handle = project.business?.handle || subdomain;
  if (handle) {
    try {
      const storageBaseDir = resolveStorageBaseDir();
      const siteDir = path.join(storageBaseDir, handle);
      const siteConfigPath = path.join(siteDir, 'site-config.json');
      fs.mkdirSync(siteDir, { recursive: true });

      let existingData: any = {};
      if (fs.existsSync(siteConfigPath)) {
        try {
          existingData = JSON.parse(fs.readFileSync(siteConfigPath, 'utf8'));
        } catch {}
      }

      const updatedPayload = {
        ...existingData,
        config: project,
        sourceHandle: handle,
        fetchedAt: existingData.fetchedAt || publishedAt,
        publishedAt,
        publicUrl: `https://${subdomain}.pwacreat.ir`,
        isDemo: false,
      };

      fs.writeFileSync(siteConfigPath, JSON.stringify(updatedPayload, null, 2), 'utf8');
    } catch (err) {
      logger.warn('publish', '[publish] Could not write site-config.json to disk', err);
    }
  }

  return NextResponse.json(
    {
      success: true,
      message: 'سایت با موفقیت منتشر شد.',
      site: project,
      publicUrl: `https://${subdomain}.pwacreat.ir`,
    },
    { status: 200, headers: corsHeaders }
  );
}
