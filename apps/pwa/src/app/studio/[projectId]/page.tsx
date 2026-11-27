'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { SiteProjectConfig, TemplateType } from '@instasite/shared';
import { PRESET_PALETTES } from '@instasite/design-system';
import { SiteRenderer } from '@instasite/site-templates';
import { UpgradeModal } from '@/components/UpgradeModal';

export default function StudioPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const router = useRouter();
  const { projectId } = use(params);

  const [config, setConfig] = useState<SiteProjectConfig | null>(null);
  const [activeTab, setActiveTab] = useState<'template' | 'color' | 'sections' | 'content' | 'seo'>('template');
  const [isLoading, setIsLoading] = useState(true);
  const [aiInstruction, setAiInstruction] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop');

  // Upgrade Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTrigger, setModalTrigger] = useState<string>('custom_domain');
  const [modalTitle, setModalTitle] = useState<string>('');
  const [modalDesc, setModalDesc] = useState<string>('');

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((res) => {
        if (!res.ok) throw new Error('پروژه یافت نشد');
        return res.json();
      })
      .then((data) => {
        setConfig(data);
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });
  }, [projectId]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-300">
          <span className="w-5 h-5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
          <span>در حال بارگذاری استودیو...</span>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-sm text-slate-300 mb-4">پروژه‌ای با این مشخصات یافت نشد.</p>
        <button
          onClick={() => router.push('/')}
          className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold"
        >
          بازگشت به لندینگ
        </button>
      </div>
    );
  }

  const openUpgrade = (trigger: string, title?: string, desc?: string) => {
    setModalTrigger(trigger);
    if (title) setModalTitle(title);
    if (desc) setModalDesc(desc);
    setModalOpen(true);
  };

  const updateConfig = async (newConfig: SiteProjectConfig) => {
    setConfig(newConfig);
    await fetch(`/api/projects/${projectId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig),
    });
  };

  const handleTemplateChange = (template: TemplateType) => {
    const updated: SiteProjectConfig = {
      ...config,
      design: {
        ...config.design,
        template,
      },
    };
    updateConfig(updated);
  };

  const handlePaletteChange = (paletteId: string) => {
    const pal = PRESET_PALETTES[paletteId];
    if (!pal) return;
    const updated: SiteProjectConfig = {
      ...config,
      design: {
        ...config.design,
        paletteId,
        tokens: { ...pal.tokens },
      },
    };
    updateConfig(updated);
  };

  const handlePrimaryColorChange = (newColor: string) => {
    const updated: SiteProjectConfig = {
      ...config,
      design: {
        ...config.design,
        tokens: {
          ...config.design.tokens,
          '--color-primary': newColor,
        },
      },
    };
    updateConfig(updated);
  };

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiInstruction.trim() || isAiLoading) return;

    if (config.studioMeta.aiEditsUsed >= config.studioMeta.aiEditsLimit) {
      openUpgrade(
        'quota_exceeded',
        'اتمام ۳ دستور هوشمند رایگان',
        'اعتبار دستورات هوش مصنوعی شما به پایان رسیده است. جهت دسترسی نامحدود به دستیار طراحی و اعمال تغییرات ساختاری، سایت خود را ارتقا دهید.'
      );
      return;
    }

    setIsAiLoading(true);
    try {
      const res = await fetch('/api/ai/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          instruction: aiInstruction,
          type: activeTab === 'color' ? 'style' : 'structure',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.quotaExceeded) {
          openUpgrade('quota_exceeded');
        } else {
          alert(data.error || 'خطا در اعمال تغییرات');
        }
        return;
      }

      setConfig(data.config);
      setAiInstruction('');
    } catch {
      alert('خطا در ارتباط با دستیار هوش مصنوعی');
    } finally {
      setIsAiLoading(false);
    }
  };

  const remainingAiCredits = config.studioMeta.aiEditsLimit - config.studioMeta.aiEditsUsed;

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Studio Top Navigation Bar */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/90 px-4 sm:px-6 flex items-center justify-between flex-shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/')}
            className="text-xs text-slate-400 hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-800"
          >
            ← لندینگ
          </button>
          <div className="text-right">
            <span className="block text-sm font-black text-white">{config.business.name}</span>
            <span className="block text-[11px] text-slate-400" dir="ltr">@{config.business.handle}</span>
          </div>
        </div>

        {/* Viewport switch (Desktop / Mobile preview) */}
        <div className="hidden md:flex items-center bg-slate-800 rounded-xl p-1 border border-slate-700">
          <button
            type="button"
            onClick={() => setViewMode('desktop')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              viewMode === 'desktop' ? 'bg-slate-700 text-white shadow' : 'text-slate-400'
            }`}
          >
            🖥 دسکتاپ
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mobile')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              viewMode === 'mobile' ? 'bg-slate-700 text-white shadow' : 'text-slate-400'
            }`}
          >
            📱 موبایل
          </button>
        </div>

        {/* Next Step / Publish CTA */}
        <button
          type="button"
          onClick={() => router.push(`/publish/${projectId}`)}
          className="px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:opacity-90 shadow-md shadow-emerald-500/20"
        >
          انتشار نهایی سایت ←
        </button>
      </header>

      {/* Main Studio Body: 2 Columns */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Right Column: Customization Tabs & AI Assistant */}
        <aside className="w-full lg:w-[420px] xl:w-[460px] border-b lg:border-b-0 lg:border-l border-slate-800 bg-slate-900 flex flex-col justify-between flex-shrink-0 order-2 lg:order-1 overflow-hidden">
          {/* Tabs Header */}
          <div className="flex items-center justify-between border-b border-slate-800 p-2 overflow-x-auto text-xs font-bold">
            <button
              onClick={() => setActiveTab('template')}
              className={`px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'template' ? 'bg-slate-800 text-white shadow' : 'text-slate-400'
              }`}
            >
              قالب و چیدمان
            </button>
            <button
              onClick={() => setActiveTab('color')}
              className={`px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'color' ? 'bg-slate-800 text-white shadow' : 'text-slate-400'
              }`}
            >
              رنگ و هویت
            </button>
            <button
              onClick={() => setActiveTab('sections')}
              className={`px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'sections' ? 'bg-slate-800 text-white shadow' : 'text-slate-400'
              }`}
            >
              سکشن‌ها
            </button>
            <button
              onClick={() => setActiveTab('content')}
              className={`px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'content' ? 'bg-slate-800 text-white shadow' : 'text-slate-400'
              }`}
            >
              متن و خدمات
            </button>
            <button
              onClick={() => setActiveTab('seo')}
              className={`px-3 py-2 rounded-xl transition-all whitespace-nowrap ${
                activeTab === 'seo' ? 'bg-slate-800 text-white shadow' : 'text-slate-400'
              }`}
            >
              گوگل و سئو
            </button>
          </div>

          {/* Tab Content Panels (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6 text-right">
            {/* Tab 1: Template Selection (Trigger 2) */}
            {activeTab === 'template' && (
              <div className="space-y-4">
                <h3 className="text-xs font-black text-slate-300">انتخاب سبک قالب:</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    onClick={() => handleTemplateChange('classic')}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      config.design.template === 'classic'
                        ? 'border-rose-500 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-bold text-white mb-1">کلاسیک (Classic)</span>
                    <span className="block text-[11px] text-slate-400">رسمی، متوازن با کارتهای منظم</span>
                  </div>

                  <div
                    onClick={() => handleTemplateChange('modern')}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      config.design.template === 'modern'
                        ? 'border-rose-500 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-bold text-white mb-1">مدرن (Modern)</span>
                    <span className="block text-[11px] text-slate-400">گرید Bento و استایل ترند نرم‌افزاری</span>
                  </div>

                  <div
                    onClick={() => handleTemplateChange('minimal')}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      config.design.template === 'minimal'
                        ? 'border-rose-500 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-bold text-white mb-1">مینیمال (Minimal)</span>
                    <span className="block text-[11px] text-slate-400">تایپوگرافی برجسته و تمرکز روی محتوا</span>
                  </div>

                  {/* Trigger 2: High Tier Custom Card */}
                  <div
                    onClick={() =>
                      openUpgrade(
                        'high_tier_design',
                        'درخواست طراحی اختصاصی برند (HIGH Tier)',
                        'تحلیل عمیق هویت بصری، پالت‌های اختصاصی لوکس و چیدمان سفارشی توسط هوش مصنوعی اختصاصی اپوبینو'
                      )
                    }
                    className="p-3.5 rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 to-amber-600/5 cursor-pointer hover:border-amber-400 transition-all relative overflow-hidden"
                  >
                    <span className="absolute top-2 left-2 text-[10px] font-black px-2 py-0.5 rounded bg-amber-500 text-slate-950">
                      ویژه
                    </span>
                    <span className="block text-xs font-black text-amber-300 mb-1">
                      طراحی اختصاصی صنف شما
                    </span>
                    <span className="block text-[11px] text-amber-200/70">
                      ساخت نسخه منحصر‌به‌فرد منطبق بر دیزاین‌بورد
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Colors & Identity */}
            {activeTab === 'color' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-black text-slate-300 mb-3">پالت‌های رنگی استاندارد:</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {Object.values(PRESET_PALETTES).map((pal) => (
                      <div
                        key={pal.id}
                        onClick={() => handlePaletteChange(pal.id)}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          config.design.paletteId === pal.id
                            ? 'border-rose-500 bg-rose-500/10'
                            : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-2">
                          <span
                            className="w-4 h-4 rounded-full border border-white/20"
                            style={{ backgroundColor: pal.tokens['--color-primary'] }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-white/20"
                            style={{ backgroundColor: pal.tokens['--color-secondary'] }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-white/20"
                            style={{ backgroundColor: pal.tokens['--color-bg'] }}
                          />
                        </div>
                        <span className="block text-xs font-bold text-white">{pal.nameFa}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800">
                  <label className="block text-xs font-bold text-slate-300 mb-2">
                    تغییر رنگ اصلی برند (اعمال آنی):
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={config.design.tokens['--color-primary']}
                      onChange={(e) => handlePrimaryColorChange(e.target.value)}
                      className="w-12 h-10 rounded-xl bg-transparent cursor-pointer border border-slate-700"
                    />
                    <span className="text-xs font-mono text-slate-300">
                      {config.design.tokens['--color-primary']}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Sections & Footer (Trigger 3) */}
            {activeTab === 'sections' && (
              <div className="space-y-4">
                <h3 className="text-xs font-black text-slate-300">مدیریت بخش‌های سایت:</h3>
                <div className="space-y-2">
                  {config.sectionsOrder.map((section, idx) => (
                    <div
                      key={section.key}
                      className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/60 flex items-center justify-between"
                    >
                      <span className="text-xs font-bold text-white">
                        {section.key === 'hero' && 'بخش ابتدایی (Hero)'}
                        {section.key === 'services' && 'خدمات و تخصص‌ها'}
                        {section.key === 'gallery' && 'گالری نمونه‌کارها'}
                        {section.key === 'steps' && 'مراحل مراجعه'}
                        {section.key === 'testimonials' && 'نظرات مشتریان'}
                        {section.key === 'faq' && 'پرسش‌های متداول'}
                        {section.key === 'booking' && 'فرم ثبت نوبت'}
                        {section.key === 'contact' && 'تماس و آدرس شعب'}
                      </span>
                      <input
                        type="checkbox"
                        checked={section.enabled}
                        onChange={(e) => {
                          const updatedSections = [...config.sectionsOrder];
                          updatedSections[idx].enabled = e.target.checked;
                          updateConfig({ ...config, sectionsOrder: updatedSections });
                        }}
                        className="w-4 h-4 accent-rose-500 rounded"
                      />
                    </div>
                  ))}
                </div>

                {/* Trigger 3: AppWebino Badge removal toggle */}
                <div className="pt-4 border-t border-slate-800">
                  <div className="p-3.5 rounded-2xl border border-slate-700 bg-slate-800/60 flex items-center justify-between">
                    <div>
                      <span className="block text-xs font-bold text-white">
                        نشان رسمی اپوبینو در فوتر
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        در پلن رایگان قفل است (حذف در دامنه اختصاصی)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openUpgrade(
                          'badge_removal',
                          'حذف نشان اپوبینو از فوتر',
                          'برای داشتن یک سایت ۱۰۰٪ شخصی‌سازی‌شده و حرفه‌ای بدون نام و نشان پلتفرم، دامنه اختصاصی خود را متصل کنید.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    >
                      🔒 ارتقا برای حذف
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Content & Text Live Editing */}
            {activeTab === 'content' && (
              <div className="space-y-4">
                <h3 className="text-xs font-black text-slate-300">ویرایش متن‌ها و مشخصات:</h3>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    نام مجموعه
                  </label>
                  <input
                    type="text"
                    value={config.business.name}
                    onChange={(e) =>
                      updateConfig({
                        ...config,
                        business: { ...config.business, name: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    شعار و معرفی کوتاه
                  </label>
                  <textarea
                    rows={2}
                    value={config.business.tagline}
                    onChange={(e) =>
                      updateConfig({
                        ...config,
                        business: { ...config.business, tagline: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    شماره تماس مستقیم
                  </label>
                  <input
                    type="text"
                    value={config.business.phones[0] || ''}
                    dir="ltr"
                    onChange={(e) => {
                      const phones = [...config.business.phones];
                      phones[0] = e.target.value;
                      updateConfig({
                        ...config,
                        business: { ...config.business, phones },
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs outline-none focus:border-rose-500 text-right"
                  />
                </div>
              </div>
            )}

            {/* Tab 5: Google & SEO Snippet Preview (Trigger 4) */}
            {activeTab === 'seo' && (
              <div className="space-y-4">
                <h3 className="text-xs font-black text-slate-300">پیش‌نمایش در نتایج گوگل:</h3>
                {/* Google SERP Simulator */}
                <div className="p-4 rounded-2xl bg-white text-slate-900 border border-slate-200 text-right space-y-1 shadow-md">
                  <div className="flex items-center gap-2 text-xs text-slate-600 mb-1" dir="ltr">
                    <span className="w-4 h-4 rounded-full bg-slate-100 flex items-center justify-center text-[10px]">🌐</span>
                    <span>https://{config.publish.subdomain}.appwebino.ir</span>
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-blue-800 hover:underline cursor-pointer">
                    {config.business.name} | وب‌سایت رسمی
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {config.business.tagline}. جهت مشاهده خدمات، نمونه‌کارها و رزرو نوبت آنلاین کلیک کنید.
                  </p>
                </div>

                {/* Trigger 4: Lock button for Google Indexing */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      openUpgrade(
                        'seo_indexing',
                        'ثبت و نمایهسازی در سرچ کنسول گوگل',
                        'با اتصال دامنه اختصاصی (.ir یا .com)، وب‌سایت شما فوراً در گوگل ایندکس شده و اسکیمای رسمی کسب‌وکار محلی برای جذب مراجعین جدید فعال می‌گردد.'
                      )
                    }
                    className="w-full py-3 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-95 shadow-md flex items-center justify-center gap-2"
                  >
                    <span>🔒 ثبت و نمایهسازی سایت در گوگل (Google Index)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* AI Chat Assistant at the bottom of panel (Trigger 5) */}
          <div className="p-3 sm:p-4 border-t border-slate-800 bg-slate-950/80">
            <div className="flex items-center justify-between text-[11px] mb-2">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                دستیار هوشمند چت AI (Gemini 3.8 Flash)
              </span>
              <span
                className={`font-black px-2 py-0.5 rounded ${
                  remainingAiCredits > 0
                    ? 'bg-purple-900/60 text-purple-300'
                    : 'bg-red-900/60 text-red-300'
                }`}
              >
                {remainingAiCredits > 0
                  ? `${remainingAiCredits} دستور رایگان باقی‌مانده`
                  : 'اتمام اعتبار'}
              </span>
            </div>

            <form onSubmit={handleAiSubmit} className="flex gap-2">
              <input
                type="text"
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                placeholder="مثلاً: رنگ را شرابی کن یا خدمات کاشت را اضافه کن..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-purple-500"
              />
              <button
                type="submit"
                disabled={isAiLoading || !aiInstruction.trim()}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-50 transition-all"
              >
                {isAiLoading ? '...' : 'اعمال'}
              </button>
            </form>
          </div>
        </aside>

        {/* Left Column: Live Interactive Preview Frame */}
        <section className="flex-1 bg-slate-900/40 p-2 sm:p-6 flex flex-col items-center justify-center overflow-hidden order-1 lg:order-2">
          {/* Live Address Bar (Trigger 1) */}
          <div className="w-full max-w-5xl bg-slate-800/80 border border-slate-700/80 rounded-t-2xl px-4 py-2.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block" />
              <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block" />
              <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block" />
            </div>

            <div className="flex items-center gap-2 bg-slate-900 px-4 py-1.5 rounded-xl border border-slate-700 text-slate-300 font-mono text-[11px]" dir="ltr">
              <span className="text-slate-500">https://</span>
              <span className="text-emerald-400 font-bold">{config.publish.subdomain}</span>
              <span>.appwebino.ir</span>
            </div>

            {/* Trigger 1: Locked custom domain button */}
            <button
              type="button"
              onClick={() =>
                openUpgrade(
                  'custom_domain',
                  'تغییر به دامنه شخصی (.ir / .com)',
                  'با اتصال دامنه اختصاصی برند شما، آدرس سایت کاملاً مستقل شده و ارزش برند شما چندین برابر افزایش می‌یابد.'
                )
              }
              className="px-3 py-1 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition-all flex items-center gap-1.5"
            >
              <span>🔒 تغییر به دامنه شخصی</span>
            </button>
          </div>

          {/* Device Mock Frame */}
          <div
            className={`w-full max-w-5xl flex-1 bg-white rounded-b-2xl overflow-y-auto shadow-2xl transition-all ${
              viewMode === 'mobile' ? 'max-w-[420px] max-h-[820px] rounded-2xl border-4 border-slate-700' : ''
            }`}
          >
            <SiteRenderer config={config} />
          </div>
        </section>
      </div>

      {/* Upgrade Modal for all conversion triggers */}
      <UpgradeModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        projectId={projectId}
        handle={config.business.handle}
        triggerSource={modalTrigger}
        title={modalTitle}
        description={modalDesc}
      />
    </div>
  );
}
