import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs';
import { logger, SiteProjectConfigSchema } from '@instasite/shared';
import { resolveSiteStorageDir } from '@instasite/crawler';
import { store } from '../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../lib/auth';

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
    const submitted = SiteProjectConfigSchema.parse(await request.json());
    const updatedConfig = {
      ...submitted,
      projectId: existing.projectId,
      ownerUserId: auth.user.id,
      business: { ...submitted.business, handle: existing.business.handle },
      publish: { ...submitted.publish, subdomain: existing.publish.subdomain, status: existing.publish.status },
    };
    store.saveProject(updatedConfig, auth.user.id);

    // Sync to disk site-config.json if directory exists
    const handle = updatedConfig.business?.handle || existing.business?.handle;
    if (handle) {
      try {
        const storageBaseDir = resolveSiteStorageDir();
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
