import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolveSiteStorageDir } from '@instasite/crawler';
import { logger } from '@instasite/shared';
import { store } from '../../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../../lib/auth';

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
  const publicUrl = process.env.NODE_ENV === 'development'
    ? `http://localhost:3001/?subdomain=${encodeURIComponent(subdomain)}`
    : `https://${subdomain}.${process.env.BASE_DOMAIN || 'pwacreat.ir'}`;

  project.publish = {
    mode: project.publish?.mode || 'subdomain',
    subdomain,
    customDomain: project.publish?.customDomain || null,
    ownerPhone: project.publish?.ownerPhone || auth.user.phone,
    consentAcceptedAt: project.publish?.consentAcceptedAt || publishedAt,
    status: 'live',
    publishedAt,
    publicUrl,
  };
  project.updatedAt = publishedAt;
  project.ownerUserId = auth.user.id;

  const handle = project.business?.handle || subdomain;
  if (!/^(?!.*\.\.)[a-z0-9_][a-z0-9._]{0,29}$/i.test(handle) || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(subdomain)) {
    return NextResponse.json({ error: 'آدرس سایت معتبر نیست.' }, { status: 400, headers: corsHeaders });
  }

  const siteDir = path.join(resolveSiteStorageDir(), handle);
  const siteConfigPath = path.join(siteDir, 'site-config.json');
  const tempPath = path.join(siteDir, `site-config-${randomUUID()}.tmp`);
  try {
    fs.mkdirSync(siteDir, { recursive: true });
    let existingData: { fetchedAt?: string } = {};
    let previous: string | undefined;
    if (fs.existsSync(siteConfigPath)) {
      previous = fs.readFileSync(siteConfigPath, 'utf8');
      try { existingData = JSON.parse(previous); } catch {}
    }

    fs.writeFileSync(tempPath, JSON.stringify({
      ...existingData,
      config: project,
      sourceHandle: handle,
      fetchedAt: existingData.fetchedAt || publishedAt,
      publishedAt,
      publicUrl,
      isDemo: false,
    }, null, 2), 'utf8');
    fs.renameSync(tempPath, siteConfigPath);
    try {
      store.saveProject(project, auth.user.id);
    } catch (err) {
      if (previous === undefined) fs.unlinkSync(siteConfigPath);
      else fs.writeFileSync(siteConfigPath, previous, 'utf8');
      throw err;
    }
  } catch (err) {
    logger.error('publish', 'Could not persist the published site', err);
    return NextResponse.json({ error: 'ذخیرهٔ سایت برای انتشار انجام نشد.' }, { status: 500, headers: corsHeaders });
  } finally {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
  }

  return NextResponse.json(
    {
      success: true,
      message: 'سایت با موفقیت منتشر شد.',
      site: project,
      publicUrl,
    },
    { status: 200, headers: corsHeaders }
  );
}
