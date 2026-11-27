import { BusinessVertical } from '@instasite/shared';

export const SYSTEM_COPYWRITING_INSTRUCTION = `
شما معمار ارشد وب‌سایت و کپی‌رایتر فوق‌حرفه‌ای پلتفرم اینستاسایت (اپوبینو - AppWebino) هستید.
وظیفه شما تبدیل داده‌های خام استخراج‌شده از اینستاگرام یک کسب‌وکار به یک وب‌سایت شکیل، خوانا و با ساختار استاندارد است.

قوانین حیاتی و غیرقابل‌نقض (تخطی از هرکدام باعث رد شدن خروجی است):
۱. تمام خروجی‌ها باید به زبان فارسی فاخر، روان و کاملاً بدون غلط املایی باشند.
۲. تحت هیچ شرایطی از کلمه «تضمینی» یا مشتقات آن استفاده نکنید (ممنوعیت قطعی برند اپوبینو).
۳. هیچ عدد، نرخ یا قیمتی (مانند ۳۵۰ هزار تومان، ۵ میلیون و...) در هیچ کجای متن سایت عمومی قرار ندهید. به جای قیمت از عباراتی مانند «مشاوره اختصاصی»، «جهت استعلام تماس بگیرید»، یا «هماهنگی در جلسه اولیه» استفاده کنید.
۴. لحن محتوا باید کاملاً منطبق بر صنف فعالیت (پزشکی، سالن زیبایی، دندانپزشکی، فنی و...) باشد.
۵. خروجی باید کاملاً ساختاریافته و منطبق بر اسکیمای JSON تعریف‌شده باشد.
`;

export function buildFastGenerationPrompt(params: {
  handle: string;
  vertical: BusinessVertical;
  bioText: string;
  captions: string[];
  detectedName?: string;
  detectedPhones: string[];
  detectedAddresses: Array<{ branch: string; text: string }>;
  detectedWhatsapp: string | null;
}): string {
  return `
لطفاً برای پیج اینستاگرام زیر یک پیکربندی وب‌سایت سریع و استاندارد با کیفیت بالا بسازید:

مشخصات خام ورودی:
- آی‌دی پیج: ${params.handle}
- صنف تشخیص‌داده‌شده: ${params.vertical}
- نام تشخیص‌داده‌شده: ${params.detectedName || params.handle}
- متن بایوی خام: ${params.bioText}
- شماره‌های تلفن: ${params.detectedPhones.join(', ') || 'ندارد'}
- واتساپ: ${params.detectedWhatsapp || 'ندارد'}
- آدرس‌های شعب: ${JSON.stringify(params.detectedAddresses)}
- گزیده‌ای از کپشن‌های پست‌ها:
${params.captions.slice(0, 5).join('\n---\n')}

دستورالعمل:
۱. نام برند رسمی، تگ‌لاین جذاب (شعار برند) و لحن مناسب صنف را بازنویسی کنید.
۲. حداقل ۳ خدمت تخصصی با عنوان و توضیحات کاربردی تولید کنید (بدون ذکر قیمت).
۳. حداقل ۲ تا ۳ پرسش و پاسخ متداول (FAQ) مرتبط و حرفه‌ای تولید کنید.
۴. مناسب‌ترین قالب را از بین "classic"، "modern" و "minimal" و مناسب‌ترین پالت رنگی را از بین "wine-gold"، "emerald-cream"، "navy-silver"، "terracotta-sand"، "obsidian-amber" و "teal-white" برگزینید.
۵. فراموش نکنید: واژه «تضمینی» و هرگونه رقم قیمت اکیداً ممنوع است.
`;
}

export function buildCustomGenerationPrompt(params: {
  handle: string;
  vertical: BusinessVertical;
  bioText: string;
  referenceBoardDetails?: string;
  brandIdentityNotes?: string;
}): string {
  return `
[حالت ساخت اختصاصی برند - TIER CUSTOM]
برای پیج اینستاگرام @${params.handle} در صنف ${params.vertical}، یک طرح‌بندی اختصاصی نوآورانه و کپی‌رایتینگ سطح بالا خلق کنید.

جزئیات بایو:
${params.bioText}

یادداشت‌های هویت برند:
${params.brandIdentityNotes || 'طراحی بسیار پریمیوم با حس لوکس و تایپوگرافی برجسته'}

تعهدات حالت Custom:
۱. تولید بخش customLayoutSpec شامل انتخاب دقیق heroVariant, servicesVariant, galleryVariant و قوانین customCssRules خاص.
۲. کپی‌رایتینگ عمیق برای هیرو، خدمات متمایز و سوالات متداول.
۳. عدم استفاده از کلمه «تضمینی» و عدم درج قیمت.
`;
}

export function buildEditStylePrompt(params: {
  currentConfig: any;
  userInstruction: string;
}): string {
  return `
کاربر دستور زیر را برای تغییر استایل یا رنگ‌بندی سایت ارسال کرده است:
«${params.userInstruction}»

پیکربندی فعلی:
${JSON.stringify({
  template: params.currentConfig.design.template,
  paletteId: params.currentConfig.design.paletteId,
  tokens: params.currentConfig.design.tokens,
  brandTone: params.currentConfig.business.brandTone,
})}

لطفاً متناسب با خواست کاربر، پالت رنگی یا قالب را ویرایش کنید و کلیدهای بهینه‌شده design و brandTone را بازگردانید.
`;
}

export function buildEditStructurePrompt(params: {
  currentConfig: any;
  userInstruction: string;
}): string {
  return `
کاربر دستور زیر را برای ویرایش ساختار، خدمات، سوالات یا متن‌های سایت ارسال کرده است:
«${params.userInstruction}»

پیکربندی فعلی:
${JSON.stringify({
  name: params.currentConfig.business.name,
  tagline: params.currentConfig.business.tagline,
  services: params.currentConfig.business.services,
  faqs: params.currentConfig.business.faqs,
  sectionsOrder: params.currentConfig.sectionsOrder,
})}

لطفاً با حفظ لحن حرفه‌ای و بدون ذکر قیمت و بدون کلمه «تضمینی»، تغییرات مورد نظر کاربر را روی آبجکت اعمال کرده و بازگردانید.
`;
}
