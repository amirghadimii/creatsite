import React from 'react';

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4" dir="rtl">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center shadow-2xl">
        <div className="w-16 h-16 bg-rose-500/10 text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-black">
          🔒
        </div>
        <h1 className="text-xl font-bold mb-2 text-white">خطای ۴۰۱ — احراز هویت الزامی است</h1>
        <p className="text-sm text-slate-400 mb-6">برای دسترسی به پنل مدیریت، ابتدا وارد حساب کاربری خود شوید.</p>
        <a
          href="/login"
          className="inline-block px-5 py-2.5 rounded-xl bg-[#0E7A5F] hover:bg-[#0c6b53] text-white font-bold text-sm transition-colors"
        >
          ورود با شماره موبایل
        </a>
      </div>
    </div>
  );
}
