import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs';
import { logger } from '@instasite/shared';
import { store } from '../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../lib/auth';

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

export async function GET(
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

  // Strict ownership check: only owner can access this site config via /api/sites/:id
  if (project.ownerUserId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما دسترسی مشاهده این سایت را ندارید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  return NextResponse.json(project, { status: 200, headers: corsHeaders });
}

export async function PUT(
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

  const existing = store.getProject(id);
  if (!existing) {
    return NextResponse.json(
      { error: 'سایت مورد نظر یافت نشد.' },
      { status: 404, headers: corsHeaders }
    );
  }

  // Strict ownership check: only owner can edit this site config
  if (existing.ownerUserId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما دسترسی ویرایش این سایت را ندارید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  try {
    const updatedConfig = await request.json();
    // Enforce ownership immutability
    updatedConfig.ownerUserId = auth.user.id;
    store.saveProject(updatedConfig, auth.user.id);

    // Sync to disk site-config.json if directory exists
    const handle = updatedConfig.business?.handle || existing.business?.handle;
    if (handle) {
      try {
        const storageBaseDir = resolveStorageBaseDir();
        const siteDir = path.join(storageBaseDir, handle);
        const siteConfigPath = path.join(siteDir, 'site-config.json');
        if (fs.existsSync(siteConfigPath)) {
          const raw = fs.readFileSync(siteConfigPath, 'utf8');
          const parsed = JSON.parse(raw);
          const newPayload = {
            ...parsed,
            config: updatedConfig,
            updatedAt: new Date().toISOString(),
          };
          fs.writeFileSync(siteConfigPath, JSON.stringify(newPayload, null, 2), 'utf8');
        }
      } catch (e) {
        logger.warn('sites', 'Failed to sync site-config to disk on PUT', e);
      }
    }

    return NextResponse.json(
      { success: true, config: updatedConfig },
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'خطا در ویرایش سایت' },
      { status: 400, headers: corsHeaders }
    );
  }
}

export async function DELETE(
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

  const existing = store.getProject(id);
  if (!existing) {
    return NextResponse.json(
      { error: 'سایت مورد نظر یافت نشد.' },
      { status: 404, headers: corsHeaders }
    );
  }

  // Strict ownership check: only owner can delete this site
  if (existing.ownerUserId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما دسترسی حذف این سایت را ندارید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  const success = store.deleteProject(existing.projectId, auth.user.id);
  if (!success) {
    return NextResponse.json(
      { error: 'خطا در حذف سایت.' },
      { status: 500, headers: corsHeaders }
    );
  }

  return NextResponse.json(
    { success: true, message: 'سایت با موفقیت حذف شد.' },
    { status: 200, headers: corsHeaders }
  );
}
