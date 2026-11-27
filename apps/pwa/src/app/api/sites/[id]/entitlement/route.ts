import { NextResponse } from 'next/server';
import { getPlanById } from '@instasite/shared';
import { store } from '../../../../../lib/store';
import { getAuthSession, getCorsHeaders } from '../../../../../lib/auth';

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

  // Strict ownership check: only owner can access site billing entitlement
  if (project.ownerUserId !== auth.user.id) {
    return NextResponse.json(
      { error: 'شما دسترسی به اطلاعات اشتراک این سایت را ندارید.' },
      { status: 403, headers: corsHeaders }
    );
  }

  const entitlement = store.getActiveEntitlementForProject(project.projectId);

  if (!entitlement) {
    return NextResponse.json(
      {
        hasActiveEntitlement: false,
        entitlement: null,
        siteId: project.projectId,
      },
      { status: 200, headers: corsHeaders }
    );
  }

  const plan = getPlanById(entitlement.planId);
  let parsedFeatures = {};
  try {
    parsedFeatures = JSON.parse(entitlement.featuresJson);
  } catch {
    // ignore
  }

  return NextResponse.json(
    {
      hasActiveEntitlement: true,
      entitlement: {
        ...entitlement,
        features: parsedFeatures,
      },
      plan: plan
        ? {
            id: plan.id,
            name: plan.name,
            description: plan.description,
            limits: plan.limits,
          }
        : null,
      siteId: project.projectId,
    },
    { status: 200, headers: corsHeaders }
  );
}
