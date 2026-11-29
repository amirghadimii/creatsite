import React from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

interface BuildingScreenProps {
  handle: string;
  error: string;
  onRetry: () => void;
  onCancel: () => void;
}

export const BuildingScreen: React.FC<BuildingScreenProps> = ({ handle, error, onRetry, onCancel }) => (
  <section className="w-full max-w-xl mx-auto px-4 py-12 text-center">
    <h1 className="text-2xl font-extrabold text-[#1E1E1E]">
      ساخت سایت برای <bdi className="font-mono text-[#0E7A5F]">@{handle}</bdi>
    </h1>
    <div className="my-6 rounded-2xl border border-[#E8E2D8] bg-white p-5">
      {error ? (
        <div role="alert" className="flex items-center justify-center gap-2 text-sm text-[#BA1A1A]">
          <AlertCircle className="size-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <div role="status" className="flex items-center justify-center gap-2 text-sm text-[#0E7A5F]">
          <Loader2 className="size-5 animate-spin" />
          <span>در حال دریافت محتوای پیج و آماده‌سازی پیش‌نمایش…</span>
        </div>
      )}
    </div>
    <div className="flex justify-center gap-3">
      {error && (
        <button type="button" onClick={onRetry} className="rounded-xl bg-[#0E7A5F] px-5 py-3 font-bold text-white">
          تلاش دوباره
        </button>
      )}
      <button type="button" onClick={onCancel} className="rounded-xl border border-[#E8E2D8] px-5 py-3">
        بازگشت
      </button>
    </div>
  </section>
);
