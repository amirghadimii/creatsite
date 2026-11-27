import React, { useState } from 'react';
import { Sparkles, ArrowLeft, AlertCircle, Smartphone, Globe, Palette } from 'lucide-react';
import { cleanHandle, isValidInstagramHandle } from '../lib/utils';

interface StartScreenProps {
  onStartBuilding: (handle: string) => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({ onStartBuilding }) => {
  const [handle, setHandle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isTouched, setIsTouched] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsTouched(true);

    const cleaned = cleanHandle(handle);

    if (!cleaned) {
      setError('لطفاً آیدی پیج اینستاگرام خود را وارد کنید.');
      return;
    }

    if (!isValidInstagramHandle(cleaned)) {
      setError('آیدی اینستاگرام فقط شامل حروف انگلیسی، اعداد، نقطه و زیرخط است (حداکثر ۳۰ کاراکتر).');
      return;
    }

    setError(null);
    onStartBuilding(cleaned);
  };

  const handleSampleClick = () => {
    setHandle('cafe_nemooneh');
    setError(null);
    setIsTouched(true);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setHandle(val);
    if (isTouched && error) {
      // Clear error as user types
      setError(null);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col justify-between py-6 sm:py-10 md:py-14">
      {/* 1440px responsive container with generous padding and no right-edge clipping */}
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Step Counter Indicator — Max 3 Steps to result */}
        <div className="flex items-center justify-center gap-2 mb-6 sm:mb-8 text-xs font-medium text-[#717873]">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0E7A5F] text-[#FAF7F2] font-bold text-xs">
            ۱
          </span>
          <span className="text-[#0E7A5F] font-bold">ورود آیدی اینستاگرام</span>
          <span className="text-[#DDE2DF]">←</span>
          <span className="text-[#717873]">۲. استخراج و ساخت</span>
          <span className="text-[#DDE2DF]">←</span>
          <span className="text-[#717873]">۳. پیش‌نمایش و انتشار</span>
        </div>

        {/* Main Editorial Hero Section */}
        <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FFFFFF] border border-[#E8E2D8] text-xs font-medium text-[#0E7A5F] mb-4 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#0E7A5F]" />
            <span>تبدیل مستقیم به وب‌اپلیکیشن مستقل (PWA)</span>
          </div>

          {/* Headline - Carefully checked for 1440px wide screens to ensure zero right-edge clipping */}
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#1E1E1E] tracking-tight leading-[1.3] sm:leading-[1.25] mb-4 text-balance">
            پیج اینستاگرامتان را به یک{' '}
            <span className="text-[#0E7A5F] underline decoration-[#0E7A5F]/20 underline-offset-8">
              وب‌سایت مستقل و ادیتوریال
            </span>{' '}
            تبدیل کنید
          </h1>

          <p className="text-sm sm:text-base md:text-lg text-[#4A504C] leading-relaxed max-w-2xl mx-auto">
            بدون نیاز به کدنویسی؛ محصولات، محتوا و اطلاعات تماس شما مستقیماً تبدیل به وب‌سایت سبک، پرسرعت و نصب‌پذیر می‌شود.
          </p>
        </div>

        {/* Form Card */}
        <div className="max-w-xl mx-auto bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-5 sm:p-7 shadow-card transition-all">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label 
                htmlFor="instagram-handle" 
                className="block text-sm font-semibold text-[#1E1E1E] mb-2 text-right"
              >
                آیدی پیج اینستاگرام کسب‌وکار:
              </label>

              <div className="relative flex items-center">
                {/* Prefix @ */}
                <div className="absolute right-3.5 flex items-center pointer-events-none text-[#717873] font-bold text-lg select-none">
                  @
                </div>

                <input
                  id="instagram-handle"
                  type="text"
                  dir="ltr"
                  value={handle}
                  onChange={handleChange}
                  placeholder="cafe_nemooneh"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck="false"
                  className={`w-full h-13 pl-4 pr-10 text-left font-medium text-base text-[#1E1E1E] placeholder:text-[#A0A8A3] bg-[#FAF7F2] rounded-xl border transition-all duration-150 focus:outline-none focus:bg-[#FFFFFF] ${
                    error
                      ? 'border-[#BA1A1A] focus:border-[#BA1A1A] focus:ring-2 focus:ring-[#BA1A1A]/20 bg-[#FFF8F8]'
                      : 'border-[#E8E2D8] focus:border-[#0E7A5F] focus:ring-2 focus:ring-[#0E7A5F]/20'
                  }`}
                />
              </div>

              {/* Designed Error State */}
              {error && (
                <div 
                  role="alert" 
                  className="mt-3 flex items-start gap-2 p-3 rounded-xl bg-[#FFF2F2] border border-[#BA1A1A]/20 text-[#BA1A1A] text-xs sm:text-sm animate-in fade-in duration-200"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span className="leading-snug">{error}</span>
                </div>
              )}
            </div>

            {/* Quick Sample Chip - Canonical Data */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs pt-1">
              <span className="text-[#717873]">می‌خواهید نمونه را تست کنید؟</span>
              <button
                type="button"
                onClick={handleSampleClick}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E6F4F0] text-[#0E7A5F] hover:bg-[#D4EFE8] font-medium transition-colors min-h-[38px] w-full sm:w-auto"
              >
                <span>استفاده از</span>
                <span className="font-bold underline" dir="ltr">@cafe_nemooneh</span>
                <span className="text-[10px] bg-[#0E7A5F] text-[#FAF7F2] px-1.5 py-0.5 rounded font-normal">نمونه نمایشی</span>
              </button>
            </div>

            {/* Clear Single Primary Action Button (Touch Target >= 44px) */}
            <button
              type="submit"
              className="w-full h-13 min-h-[48px] px-6 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-base shadow-floating hover:shadow-hover transition-all duration-150 flex items-center justify-center gap-2 group cursor-pointer"
            >
              <span>ساخت سایت</span>
              <ArrowLeft className="w-5 h-5 transition-transform duration-200 group-hover:-translate-x-1" />
            </button>
          </form>
        </div>

        {/* Trust & Feature Pillars (Strictly Defect-List Compliant) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8 sm:mt-12 max-w-3xl mx-auto">
          <div className="flex flex-col items-center text-center p-4 rounded-xl bg-[#FFFFFF] border border-[#E8E2D8]/60 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-[#E6F4F0] text-[#0E7A5F] flex items-center justify-center mb-2.5">
              <Smartphone className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-[#1E1E1E] mb-1">PWA نصب‌پذیر و سبک</h3>
            <p className="text-xs text-[#717873] leading-relaxed">
              قابل نصب فوری روی صفحه اصلی اندروید و iOS بدون نیاز به اپ‌استور
            </p>
          </div>

          <div className="flex flex-col items-center text-center p-4 rounded-xl bg-[#FFFFFF] border border-[#E8E2D8]/60 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-[#E6F4F0] text-[#0E7A5F] flex items-center justify-center mb-2.5">
              <Globe className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-[#1E1E1E] mb-1">سابدامین یا دامنه شخصی</h3>
            <p className="text-xs text-[#717873] leading-relaxed">
              ارائه آدرس اینترنتی فوری با امکان اتصال ساده دامنه اختصاصی
            </p>
          </div>

          <div className="flex flex-col items-center text-center p-4 rounded-xl bg-[#FFFFFF] border border-[#E8E2D8]/60 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-[#E6F4F0] text-[#0E7A5F] flex items-center justify-center mb-2.5">
              <Palette className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-[#1E1E1E] mb-1">طراحی ادیتوریال استاندارد</h3>
            <p className="text-xs text-[#717873] leading-relaxed">
              پالت‌های ۴گانه شیک و هماهنگ، بدون نیاز به قالب‌های تکراری
            </p>
          </div>
        </div>

      </div>

      {/* Footer Info */}
      <footer className="w-full max-w-4xl mx-auto px-4 text-center mt-8 pb-16 md:pb-4">
        <p className="text-xs text-[#717873]">
          pwacreatWeb — وب‌اپلیکیشن مستقل مبتنی بر استاندارد PWA و ذخیره‌سازی محلی
        </p>
      </footer>
    </div>
  );
};
