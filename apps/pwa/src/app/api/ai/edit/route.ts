import { NextResponse } from 'next/server';
import { InstasiteAiClient } from '@instasite/ai-engine';
import { store } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const { projectId, instruction, type } = await request.json();
    const config = store.getProject(projectId);
    if (!config) {
      return NextResponse.json({ error: 'پروژه یافت نشد.' }, { status: 404 });
    }

    // Check free quota
    if (config.studioMeta.aiEditsUsed >= config.studioMeta.aiEditsLimit) {
      // Record a warm lead for quota exceeded
      store.addLead({
        projectId: config.projectId,
        handle: config.business.handle,
        ownerName: null,
        ownerPhone: config.publish.ownerPhone || 'ثبت نشده',
        requestedAction: 'quota_exceeded',
        desiredDomain: null,
        temperature: 'warm',
        notes: `کاربر به سقف ۳ دستور رایگان رسید. آخرین دستور: ${instruction}`,
      });

      return NextResponse.json(
        {
          quotaExceeded: true,
          error: 'اعتبار ۳ دستور هوشمند رایگان شما به پایان رسیده است. جهت دسترسی نامحدود سایت خود را ارتقا دهید.',
        },
        { status: 403 }
      );
    }

    const aiClient = new InstasiteAiClient({ isMockMode: true });
    let updated;

    if (type === 'style') {
      updated = await aiClient.editStyle(config, instruction);
    } else {
      updated = await aiClient.editStructure(config, instruction);
    }

    store.saveProject(updated);

    return NextResponse.json({
      success: true,
      config: updated,
      remainingCredits: updated.studioMeta.aiEditsLimit - updated.studioMeta.aiEditsUsed,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
