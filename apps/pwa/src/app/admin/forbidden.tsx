import React from 'react';

export default function ForbiddenPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4" dir="rtl">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center shadow-2xl">
        <div className="w-16 h-16 bg-amber-500/10 text-amber-400 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-black">
          🚫
        </div>
        <h1 className="text-xl font-bold mb-2 text-white">خطای ۴۰۳ — دسترسی غیرمجاز</h1>
        <p className="text-sm text-slate-400 mb-6">شماره همراه شما در لیست مدیران مجاز سیستم نیست.</p>
        <a
          href="/"
          className="inline-block px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm transition-colors"
        >
          بازگشت به صفحه اصلی
        </a>
      </div>
    </div>
  );
}
