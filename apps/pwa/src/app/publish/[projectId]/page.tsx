'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { SiteProjectConfig } from '@instasite/shared';
import { UpgradeModal } from '@/components/UpgradeModal';

export default function PublishPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const router = useRouter();
  const { projectId } = use(params);

  const [config, setConfig] = useState<SiteProjectConfig | null>(null);
  const [ownerPhone, setOwnerPhone] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Upgrade Modal
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((res) => res.json())
      .then((data) => {
        setConfig(data);
        if (data.business.phones?.[0]) {
          setOwnerPhone(data.business.phones[0]);
        }
      });
  }, [projectId]);

  if (!config) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400 text-xs">
        در حال بارگذاری اطلاعات انتشار...
      </div>
    );
  }

  const handleSubdomainPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanPhone = ownerPhone.trim().replace(/\D/g, '');
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره همراه معتبر (۰۹...) مالک پیج را جهت فعال‌سازی وارد کنید.');
      return;
    }

    if (!consentChecked) {
      setError('لطفاً تیک تایید مالکیت محتوا و پیج را علامت بزنید.');
      return;
    }

    setIsPublishing(true);
    try {
      const updatedConfig: SiteProjectConfig = {
        ...config,
        publish: {
          ...config.publish,
          ownerPhone: cleanPhone,
          consentAcceptedAt: new Date().toISOString(),
          status: 'live',
        },
      };

      // Save project
      await fetch(`/api/projects/${projectId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedConfig),
      });

      // Also record as a warm lead in the system
      await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          handle: config.business.handle,
          ownerPhone: cleanPhone,
          requestedAction: 'subdomain_publish',
          desiredDomain: `${config.publish.subdomain}.appwebino.ir`,
          temperature: 'warm',
          notes: 'انتشار موفقیت‌آمیز روی سابدامین رایگان',
        }),
      });

      router.push(`/done/${projectId}`);
    } catch (err: any) {
      setError(err?.message || 'خطا در انتشار سایت');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6 max-w-4xl mx-auto w-full text-right">
      <div className="text-center mb-8">
        <h1 className="text-2xl sm:text-3xl font-black text-white mb-2">
          مسیر انتشار وب‌سایت شما
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto">
          یکی از دو مسیر زیر را برای فعال‌سازی آدرس سایت خود برگزینید:
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full mb-8">
        {/* Card 1: Free Subdomain Publish */}
        <div className="rounded-3xl p-6 sm:p-8 bg-slate-800/60 border border-slate-700 flex flex-col justify-between shadow-xl">
          <div>
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-lg mb-4">
              ✓
            </div>
            <h3 className="text-base sm:text-lg font-black text-white mb-2">
              انتشار سریع برای لینک بایو
            </h3>
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800 mb-4">
              زیردامنه رایگان اپوبینو
            </span>
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              سایت شما فوراً روی آدرس اختصاصی زیر فعال شده و می‌توانید لینک آن را در بایوی اینستاگرام قرار دهید:
            </p>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-center font-mono text-xs text-emerald-400 mb-6" dir="ltr">
              https://{config.publish.subdomain}.appwebino.ir
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleSubdomainPublish} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  شماره همراه مالک پیج
                </label>
                <input
                  type="tel"
                  required
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  placeholder="09121234567"
                  dir="ltr"
                  className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-500 text-right"
                />
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-emerald-500 rounded"
                />
                <span className="text-[11px] text-slate-300 leading-normal">
                  تایید می‌کنم که مالک یا نماینده رسمی پیج اینستاگرام @{config.business.handle} هستم.
                </span>
              </label>

              <button
                type="submit"
                disabled={isPublishing}
                className="w-full py-3.5 rounded-xl font-black text-xs sm:text-sm bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50"
              >
                {isPublishing ? 'در حال انتشار...' : 'انتشار فوری روی زیردامنه رایگان'}
              </button>
            </form>
          </div>
        </div>

        {/* Card 2: Custom Domain & Google Indexing (Trigger 6 -> Hot Lead) */}
        <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-amber-500/10 via-slate-800/80 to-purple-600/10 border-2 border-amber-500/50 flex flex-col justify-between shadow-2xl relative overflow-hidden">
          <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black">
            پیشنهاد ویژه
          </div>

          <div>
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-lg mb-4">
              ★
            </div>
            <h3 className="text-base sm:text-lg font-black text-white mb-2">
              راه‌اندازی رسمی روی دامنه اختصاصی
            </h3>
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-amber-950 text-amber-300 border border-amber-800 mb-4">
              اتصال به گوگل + دامنه شخصی .ir / .com
            </span>
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              ثبت وب‌سایت در نتایج گوگل (SEO)، حذف نشان اپوبینو، هاست پرسرعت ابری اختصاصی و پشتیبانی تیم فنی آژانس.
            </p>

            <div className="space-y-2.5 text-xs text-slate-200 mb-8">
              <div className="flex items-center gap-2">
                <span className="text-amber-400">✓</span>
                <span>دامنه کاملاً مستقل با نام برند شما (مثلاً yourname.ir)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-amber-400">✓</span>
                <span>اسکیمای کامل کسب‌وکار محلی جهت نمایش در نتایج گوگل</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-amber-400">✓</span>
                <span>دسترسی نامحدود به دستیار هوشمند طراحی و به‌روزرسانی محتوا</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="w-full py-3.5 rounded-xl font-black text-xs sm:text-sm bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 hover:from-amber-400 hover:to-amber-500 shadow-lg shadow-amber-500/20 transition-all"
          >
            مشاوره رایگان و راه‌اندازی با دامنه اختصاصی ←
          </button>
        </div>
      </div>

      <UpgradeModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        projectId={projectId}
        handle={config.business.handle}
        triggerSource="custom_domain"
        title="راه‌اندازی با دامنه اختصاصی برند شما"
        description="جهت مشاوره رایگان، بررسی ثبت دامنه مدنظر و تنظیمات فنی اختصاصی، شماره تماس خود را ثبت نمایید."
      />
    </div>
  );
}
