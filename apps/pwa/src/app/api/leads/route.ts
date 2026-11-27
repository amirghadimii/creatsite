import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      projectId,
      handle,
      ownerName,
      ownerPhone,
      requestedAction,
      desiredDomain,
      temperature = 'warm',
      notes,
    } = body;

    if (!ownerPhone) {
      return NextResponse.json({ error: 'شماره موبایل الزامی است.' }, { status: 400 });
    }

    const lead = store.addLead({
      projectId: projectId || 'general',
      handle: handle || 'unknown',
      ownerName: ownerName || null,
      ownerPhone,
      requestedAction: requestedAction || 'custom_domain',
      desiredDomain: desiredDomain || null,
      temperature,
      notes: notes || null,
    });

    return NextResponse.json({ success: true, lead });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const filter = searchParams.get('temperature') as 'warm' | 'hot' | null;
  const leads = store.getLeads(filter || undefined);
  return NextResponse.json({ success: true, leads });
}
