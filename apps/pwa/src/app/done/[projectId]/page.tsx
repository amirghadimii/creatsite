'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { SiteProjectConfig } from '@instasite/shared';
import { UpgradeModal } from '@/components/UpgradeModal';

export default function DonePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const router = useRouter();
  const { projectId } = use(params);

  const [config, setConfig] = useState<SiteProjectConfig | null>(null);
  const [copied, setCopied] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTrigger, setModalTrigger] = useState('custom_domain');

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((res) => res.json())
      .then((data) => setConfig(data));
  }, [projectId]);

  if (!config) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400 text-xs">
        در حال بارگذاری اطلاعات نهایی...
      </div>
    );
  }

  const liveUrl = `https://${config.publish.subdomain}.appwebino.ir`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(liveUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const openUpgrade = (trigger: string) => {
    setModalTrigger(trigger);
    setModalOpen(true);
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6 max-w-2xl mx-auto w-full text-center">
      <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-3xl font-black mb-4 mx-auto animate-bounce">
        ✓
      </div>

      <h1 className="text-2xl sm:text-3xl font-black text-white mb-2">
        وب‌سایت شما با موفقیت منتشر شد!
      </h1>
      <p className="text-xs sm:text-sm text-slate-300 mb-8 max-w-md mx-auto">
        آدرس زیر هم‌اکنون به صورت عمومی فعال است. لینک را کپی کرده و در بایوی اینستاگرام خود قرار دهید.
      </p>

      {/* Live Link Card */}
      <div className="w-full p-4 sm:p-6 rounded-3xl bg-slate-800/80 border border-slate-700 shadow-2xl mb-8 text-right">
        <label className="block text-xs font-bold text-slate-400 mb-2">
          آدرس زنده وب‌سایت شما:
        </label>
        <div className="flex items-center gap-2 p-2 rounded-2xl bg-slate-900 border border-slate-700 mb-4">
          <input
            type="text"
            readOnly
            value={liveUrl}
            dir="ltr"
            className="flex-1 bg-transparent text-emerald-400 font-mono text-xs sm:text-sm px-3 py-2 outline-none font-bold text-left"
          />
          <button
            type="button"
            onClick={copyToClipboard}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-600'
            }`}
          >
            {copied ? '✓ کپی شد!' : 'کپی لینک'}
          </button>
        </div>

        {/* Local QR Code preview box */}
        <div className="p-4 rounded-2xl bg-white text-slate-900 flex items-center justify-between">
          <div className="text-right">
            <span className="block text-xs font-black text-slate-900">کیوآر کد اختصاصی (QR Code)</span>
            <span className="block text-[11px] text-slate-600 mt-0.5">
              مناسب برای چاپ روی کارت ویزیت، بنر و پیشخوان مطب/فروشگاه
            </span>
          </div>
          {/* Inline SVG QR-Code representation */}
          <div className="w-16 h-16 bg-slate-100 rounded-lg p-1 border border-slate-200 flex items-center justify-center font-mono text-[9px] text-center font-bold">
            [QR CODE]
          </div>
        </div>
      </div>

      {/* Conversion Next Steps Cards */}
      <div className="w-full text-right mb-6">
        <h2 className="text-xs font-black text-slate-400 mb-3 text-center">
          گام‌های بعدی برای توسعه و رشد کسب‌وکار شما:
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            onClick={() => openUpgrade('custom_domain')}
            className="p-3.5 rounded-2xl bg-slate-800/40 border border-slate-700 hover:border-amber-500/50 cursor-pointer transition-all"
          >
            <span className="block text-xs font-bold text-amber-300 mb-1">اتصال دامنه شخصی (.ir)</span>
            <span className="block text-[10px] text-slate-400">حذف پسوند اپوبینو و ثبت نام اختصاصی شما</span>
          </div>

          <div
            onClick={() => openUpgrade('seo_indexing')}
            className="p-3.5 rounded-2xl bg-slate-800/40 border border-slate-700 hover:border-blue-500/50 cursor-pointer transition-all"
          >
            <span className="block text-xs font-bold text-blue-300 mb-1">ایندکس و سئو در گوگل</span>
            <span className="block text-[10px] text-slate-400">حضور در نتایج جستجوی شهر و صنف شما</span>
          </div>

          <div
            onClick={() => openUpgrade('high_tier_design')}
            className="p-3.5 rounded-2xl bg-slate-800/40 border border-slate-700 hover:border-purple-500/50 cursor-pointer transition-all"
          >
            <span className="block text-xs font-bold text-purple-300 mb-1">طراحی اختصاصی HIGH</span>
            <span className="block text-[10px] text-slate-400">مشاوره برندینگ و دیزاین اختصاصی تیم اپوبینو</span>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => router.push(`/studio/${projectId}`)}
          className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold"
        >
          بازگشت به استودیو
        </button>
      </div>

      <UpgradeModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        projectId={projectId}
        handle={config.business.handle}
        triggerSource={modalTrigger}
      />
    </div>
  );
}
