'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LandingPage() {
  const router = useRouter();
  const [handle, setHandle] = useState('');
  const [tier, setTier] = useState<'fast' | 'custom'>('fast');
  const [vertical, setVertical] = useState('beauty-clinic');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const clean = handle
      .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, '')
      .replace(/[@/]/g, '')
      .trim()
      .toLowerCase();

    if (!clean) {
      setError('لطفاً آیدی پیج اینستاگرام خود را وارد کنید.');
      return;
    }

    setIsLoading(true);
    // Navigate to live fetching step
    router.push(`/fetch/${clean}?tier=${tier}&vertical=${vertical}`);
  };

  return (
    <div className="flex-1 flex flex-col justify-between w-full">
      {/* Header */}
      <header className="w-full border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-500 via-purple-600 to-amber-500 flex items-center justify-center text-white font-black text-xl shadow-lg">
              IS
            </div>
            <div className="text-right">
              <span className="block font-black text-lg text-white tracking-tight">اینستاسایت</span>
              <span className="block text-[11px] text-slate-400">اپوبینو (AppWebino.ir)</span>
            </div>
          </div>

          <a
            href="https://appwebino.ir"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-slate-300 hover:text-white px-3.5 py-2 rounded-xl border border-slate-700 hover:border-slate-500 transition-all"
          >
            آژانس اپوبینو
          </a>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 md:py-20 text-center flex-1 flex flex-col justify-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-xs font-semibold text-rose-400 mb-6 mx-auto">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
          موتور نسل جدید تبدیل پیج اینستاگرام به وب‌سایت
        </div>

        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white leading-tight sm:leading-tight mb-6">
          پیج اینستاتو بده، <br className="hidden sm:inline" />
          <span className="bg-gradient-to-l from-amber-400 via-rose-500 to-purple-500 bg-clip-text text-transparent">
            سایتتو تحویل بگیر
          </span>
        </h1>

        <p className="text-sm sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed mb-10">
          تنها با وارد کردن آیدی پیج، هوش مصنوعی اپوبینو عکس‌ها، هایلایت‌ها و بایوی شما را تحلیل کرده و در چند ثانیه یک وب‌سایت اختصاصی، سریع و واکنش‌گرا تحویل می‌دهد.
        </p>

        {/* Input Card */}
        <div className="w-full max-w-xl mx-auto p-4 sm:p-6 rounded-3xl bg-slate-800/60 border border-slate-700 shadow-2xl backdrop-blur">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs text-right">
                {error}
              </div>
            )}

            <div className="relative">
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="آیدی پیج (مثال: doctor.jabbari یا لینک)"
                dir="ltr"
                required
                className="w-full pl-12 pr-4 py-4 rounded-2xl bg-slate-900 border border-slate-600 text-white text-base sm:text-lg font-bold placeholder:text-slate-500 outline-none focus:border-rose-500 transition-all text-left"
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-lg">
                @
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-right">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  صنف فعالیت
                </label>
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs outline-none"
                >
                  <option value="beauty-clinic">کلینیک پوست، مو و زیبایی</option>
                  <option value="dental">دندانپزشکی و سلامت دهان</option>
                  <option value="pharmacy">داروخانه و محصولات سلامت</option>
                  <option value="retail-shop">فروشگاه آنلاین و پوشاک</option>
                  <option value="cafe-restaurant">کافه و رستوران</option>
                  <option value="technical-service">خدمات فنی و تعمیرات</option>
                  <option value="academy">آموزشگاه و دوره‌های آموزشی</option>
                  <option value="corporate">شرکتی و مشاوره کسب‌وکار</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  حالت ساخت
                </label>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs outline-none"
                >
                  <option value="fast">ساخت فوری (رایگان)</option>
                  <option value="custom">نسخه اختصاصی برند (HIGH)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 rounded-2xl font-black text-base bg-gradient-to-r from-rose-500 via-purple-600 to-indigo-600 text-white hover:opacity-95 transition-all shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>در حال اتصال...</span>
                </>
              ) : (
                <>
                  <span>ساخت فوری سایت من</span>
                  <span>←</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Showcase of Created Sites */}
        <div className="mt-16 pt-12 border-t border-slate-800 text-right">
          <h2 className="text-sm font-bold text-slate-400 mb-6 text-center">
            نمونه سایت‌های ساخته‌شده با اینستاسایت
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold">
                🩺
              </div>
              <div>
                <h3 className="text-xs font-bold text-white">کلینیک دکتر جباری</h3>
                <span className="text-[10px] text-slate-400" dir="ltr">doctorjabbari.appwebino.ir</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                ☕
              </div>
              <div>
                <h3 className="text-xs font-bold text-white">کافه و رستوران ونک</h3>
                <span className="text-[10px] text-slate-400" dir="ltr">cafevanak.appwebino.ir</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
                🦷
              </div>
              <div>
                <h3 className="text-xs font-bold text-white">دندانپزشکی دکتر رضایی</h3>
                <span className="text-[10px] text-slate-400" dir="ltr">drrezaei.appwebino.ir</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-slate-800 py-6 px-4 text-center text-xs text-slate-500">
        کلیه حقوق برای آژانس اپوبینو (AppWebino.ir) محفوظ است.
      </footer>
    </div>
  );
}
