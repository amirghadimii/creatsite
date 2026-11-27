import { NextResponse } from 'next/server';
import { getPlans } from '@instasite/shared';
import { getCorsHeaders } from '../../../../lib/auth';

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request) {
  const corsHeaders = getCorsHeaders(request);
  const plans = getPlans();

  return NextResponse.json({ plans }, { status: 200, headers: corsHeaders });
}
