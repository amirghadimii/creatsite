import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs';
import { logger } from '@instasite/shared';
import { store } from '../../../../../../lib/store';
import { getCorsHeaders } from '../../../../../../lib/auth';
import { verifyAdminSession } from '../../../../../../lib/admin-auth';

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
  const adminAuth = verifyAdminSession(request);

  if (!adminAuth.authorized) {
    return NextResponse.json(
      { error: adminAuth.error, code: adminAuth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN' },
      { status: adminAuth.status, headers: corsHeaders }
    );
  }

  const { id } = await params;
  const project = store.getProject(id);

  if (!project) {
    return NextResponse.json(
      { error: 'سایت مورد نظر یافت نشد.' },
      { status: 404, headers: corsHeaders }
    );
  }

  const now = new Date().toISOString();

  // 1. Flip publish.status back to draft
  project.publish = {
    ...project.publish,
    status: 'draft',
  };
  project.updatedAt = now;

  // 2. Persist update in SQLite DB
  store.saveProject(project, project.ownerUserId || undefined);

  // 3. Sync to disk site-config.json so renderer stops serving it as live
  const handle = project.business?.handle || project.publish?.subdomain || id;
  if (handle) {
    try {
      const storageBaseDir = resolveStorageBaseDir();
      const siteDir = path.join(storageBaseDir, handle);
      const siteConfigPath = path.join(siteDir, 'site-config.json');

      if (fs.existsSync(siteDir)) {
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
          updatedAt: now,
        };

        fs.writeFileSync(siteConfigPath, JSON.stringify(updatedPayload, null, 2), 'utf8');

        // If published folder exists, remove static index.html or folder so renderer doesn't serve it as live
        const publishedDir = path.join(siteDir, 'published');
        if (fs.existsSync(publishedDir)) {
          try {
            fs.rmSync(publishedDir, { recursive: true, force: true });
          } catch {}
        }
      }
    } catch (diskErr) {
      logger.warn('admin', '[admin-unpublish] Disk sync warning', diskErr);
    }
  }

  return NextResponse.json(
    {
      success: true,
      message: 'سایت با موفقیت از حالت انتشار خارج شد و به پیش‌نویس بازگشت.',
      site: project,
    },
    { status: 200, headers: corsHeaders }
  );
}
