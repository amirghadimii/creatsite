'use client';

import React, { useState } from 'react';

export interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  handle: string;
  triggerSource: string; // e.g., 'custom_domain' | 'high_tier_design' | 'badge_removal' | 'seo_indexing' | 'quota_exceeded'
  title?: string;
  description?: string;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  projectId,
  handle,
  triggerSource,
  title = 'ارتقا به نسخه حرفه‌ای و دامنه اختصاصی',
  description = 'برای فعال‌سازی دامنه شخصی، نمایه شدن در نتایج گوگل، حذف نشان فوتر و مشاوره اختصاصی، شماره تماس خود را ثبت نمایید.',
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [desiredDomain, setDesiredDomain] = useState(`${handle.replace(/[^a-zA-Z0-9]/g, '')}.ir`);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanPhone = phone.trim().replace(/\D/g, '');
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل ۱۱ رقمی معتبر وارد کنید (مثال: 09121234567).');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          handle,
          ownerName: name.trim() || null,
          ownerPhone: cleanPhone,
          requestedAction: triggerSource,
          desiredDomain: desiredDomain.trim() || null,
          temperature: 'hot', // کاربرانی که فرم ارتقا پر میکنند لید داغ هستند
          notes: `ثبت درخواست از طریق تریگر: ${triggerSource}`,
        }),
      });

      if (!res.ok) {
        throw new Error('خطا در ثبت درخواست');
      }

      setIsSuccess(true);
    } catch (err: any) {
      setError(err?.message || 'خطایی در ثبت اطلاعات رخ داد.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-3xl p-6 sm:p-8 border shadow-2xl bg-slate-900 border-slate-700 text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 left-5 w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
        >
          ✕
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-xl font-bold">
            ★
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-black text-white">{title}</h3>
            <p className="text-xs text-slate-400 mt-0.5">پلتفرم رشد و توسعه اختصاصی اپوبینو</p>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-6">
          {description}
        </p>

        {isSuccess ? (
          <div className="p-6 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xl font-bold">
              ✓
            </div>
            <h4 className="text-base font-bold text-emerald-200 mb-1">
              درخواست شما با اولویت بالا ثبت گردید
            </h4>
            <p className="text-xs text-emerald-300/90 leading-relaxed">
              کارشناس فنی اپوبینو ظرف ساعات آینده جهت هماهنگی تنظیم DNS دامنه، سئو و امکانات پیشرفته با شما تماس خواهد گرفت.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-500"
            >
              متوجه شدم
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                نام و نام خانوادگی مالک پیج
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: دکتر علیرضا جباری"
                className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                شماره موبایل جهت مشاوره و تحویل
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09121234567"
                dir="ltr"
                className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-amber-500 text-right"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                دامنه اختصاصی پیشنهادی (.ir یا .com)
              </label>
              <input
                type="text"
                value={desiredDomain}
                onChange={(e) => setDesiredDomain(e.target.value)}
                placeholder="doctorjabbari.ir"
                dir="ltr"
                className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm outline-none focus:border-amber-500 text-right"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-3.5 rounded-xl font-bold text-sm bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 hover:from-amber-400 hover:to-amber-500 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50"
            >
              {isSubmitting ? 'در حال ثبت...' : 'ثبت درخواست ارتقا و مشاوره رایگان'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
