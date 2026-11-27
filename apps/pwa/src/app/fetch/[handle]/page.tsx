'use client';

import React, { useEffect, useState, use } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function FetchingPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { handle } = use(params);

  const tier = searchParams.get('tier') || 'fast';
  const vertical = searchParams.get('vertical') || 'beauty-clinic';

  const [currentStep, setCurrentStep] = useState(1);
  const [progressPercent, setProgressPercent] = useState(10);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('در حال اتصال به اینستاگرام...');
  const [error, setError] = useState<string | null>(null);

  const steps = [
    { id: 1, label: 'خواندن مشخصات و بیوگرافی پیج' },
    { id: 2, label: 'دریافت لوگو و تصویر شاخص' },
    { id: 3, label: 'استخراج هایلایت‌های خدمات و متن‌ها' },
    { id: 4, label: 'تبدیل تصاویر به فرمت بهینه WebP' },
    { id: 5, label: 'چیدمان هوشمند و آماده‌سازی استودیو' },
  ];

  useEffect(() => {
    let isCancelled = false;

    // Trigger crawler pipeline API call
    const startCrawling = async () => {
      try {
        // Step 1: Initiating
        setCurrentStep(1);
        setProgressPercent(20);
        setStatusText('در حال خواندن اطلاعات پیج...');

        // In second 2: show detected profile
        const timer1 = setTimeout(() => {
          if (isCancelled) return;
          setCurrentStep(2);
          setProgressPercent(40);
          setProfileName(handle.replace(/[._]/g, ' ').toUpperCase());
          setStatusText('دریافت لوگو و نمایه اولیه پیج...');
        }, 1200);

        const timer2 = setTimeout(() => {
          if (isCancelled) return;
          setCurrentStep(3);
          setProgressPercent(65);
          setStatusText('استخراج هایلایت‌ها و خدمات...');
        }, 2400);

        const timer3 = setTimeout(() => {
          if (isCancelled) return;
          setCurrentStep(4);
          setProgressPercent(85);
          setStatusText('بهینه‌سازی تصاویر با موتور Sharp...');
        }, 3600);

        const res = await fetch('/api/crawl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ handle, tier, vertical }),
        });

        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'خطا در تحلیل پیج اینستاگرام');
        }

        const data = await res.json();
        if (isCancelled) return;

        setCurrentStep(5);
        setProgressPercent(100);
        setStatusText('سایت شما آماده شد! در حال انتقال به استودیو...');

        setTimeout(() => {
          router.push(`/studio/${data.projectId}`);
        }, 800);
      } catch (err: any) {
        if (!isCancelled) {
          setError(err?.message || 'خطایی رخ داد.');
        }
      }
    };

    startCrawling();

    return () => {
      isCancelled = true;
    };
  }, [handle, tier, vertical, router]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 text-center max-w-xl mx-auto w-full">
      {/* Brand logo & Handle badge */}
      <div className="relative mb-6">
        <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-rose-500 to-purple-600 p-1 animate-pulse shadow-xl">
          <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-3xl font-black text-white">
            {handle.substring(0, 2).toUpperCase()}
          </div>
        </div>
        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 whitespace-nowrap" dir="ltr">
          @{handle}
        </span>
      </div>

      <h1 className="text-xl sm:text-2xl font-black text-white mb-2">
        {profileName ? `در حال ساخت سایت ${profileName}` : 'در حال تحلیل پیج اینستاگرام...'}
      </h1>

      <p className="text-xs sm:text-sm text-slate-400 mb-8">{statusText}</p>

      {/* Progress Bar */}
      <div className="w-full bg-slate-800 rounded-full h-3 mb-8 overflow-hidden p-0.5 border border-slate-700">
        <div
          className="bg-gradient-to-r from-rose-500 via-purple-600 to-indigo-500 h-full rounded-full transition-all duration-500 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Step by step checklist */}
      <div className="w-full rounded-2xl bg-slate-800/50 border border-slate-700/60 p-4 sm:p-5 text-right space-y-3.5">
        {steps.map((s) => {
          const isDone = s.id < currentStep || progressPercent === 100;
          const isCurrent = s.id === currentStep && progressPercent < 100;

          return (
            <div key={s.id} className="flex items-center gap-3">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  isDone
                    ? 'bg-emerald-500 text-white'
                    : isCurrent
                    ? 'bg-purple-600 text-white animate-spin'
                    : 'bg-slate-700 text-slate-400'
                }`}
              >
                {isDone ? '✓' : isCurrent ? '○' : s.id}
              </div>
              <span
                className={`text-xs sm:text-sm font-medium ${
                  isDone
                    ? 'text-emerald-400'
                    : isCurrent
                    ? 'text-white font-bold'
                    : 'text-slate-500'
                }`}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="mt-6 p-4 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs w-full">
          {error}
          <button
            type="button"
            onClick={() => router.push('/')}
            className="block mt-2 mx-auto px-4 py-1.5 rounded-xl bg-red-900 text-white font-bold"
          >
            تلاش مجدد
          </button>
        </div>
      )}
    </div>
  );
}
