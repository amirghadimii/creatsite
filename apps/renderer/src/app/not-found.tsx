import React from 'react';
import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div
      dir="rtl"
      lang="fa"
      className="min-h-screen w-full flex items-center justify-center bg-gray-50 text-gray-900 px-4 font-sans"
    >
      <div className="max-w-md w-full text-center bg-white p-8 sm:p-10 rounded-2xl shadow-lg border border-gray-100">
        <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
          ۴۰۴
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold mb-3 text-gray-900">
          صفحه یا سایت پیدا نشد
        </h1>
        <p className="text-sm sm:text-base text-gray-600 mb-8 leading-relaxed">
          سایت یا ساب‌دامین مورد نظر شما در سیستم ثبت نشده یا هنوز منتشر نشده است.
        </p>
        <div className="pt-2">
          <span className="text-xs text-gray-400 block mb-4">
            پلتفرم ساخت وب‌سایت آنی اینستاسایت (PwaCreat)
          </span>
          <a
            href="/"
            className="inline-block px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-xl transition-colors shadow-sm"
          >
            صفحه اصلی
          </a>
        </div>
      </div>
    </div>
  );
}
