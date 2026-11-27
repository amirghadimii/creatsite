import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Loader2, 
  Circle, 
  ArrowLeft, 
  Sparkles, 
  Smartphone, 
  Layers, 
  UserCheck,
  X
} from 'lucide-react';
import { toPersianDigits } from '../lib/utils';

interface BuildingScreenProps {
  handle: string;
  onComplete: () => void;
  onCancel: () => void;
  /**
   * برای تست یا شبیه‌سازی سریع
   */
  autoCompleteDelayMs?: number;
}

interface StepInfo {
  id: number;
  title: string;
  description: string;
  icon: React.ElementType;
}

const STEPS: StepInfo[] = [
  {
    id: 1,
    title: 'دریافت پروفایل و بیوگرافی پیج',
    description: 'استخراج عنوان، عکس نمایه و متن بیوگرافی کسب‌وکار',
    icon: UserCheck,
  },
  {
    id: 2,
    title: 'دسته‌بندی و استخراج کاتالوگ محصولات',
    description: 'بهینه‌سازی تصاویر به فرمت سبک وب و تنظیم ساختار آیتم‌ها',
    icon: Layers,
  },
  {
    id: 3,
    title: 'چیدمان وب‌اپلیکیشن مستقل (PWA)',
    description: 'اعمال پالت ادیتوریال زمردی، کش محلی و تنظیم فونت وزیرمتن',
    icon: Smartphone,
  },
];

export const BuildingScreen: React.FC<BuildingScreenProps> = ({
  handle,
  onComplete,
  onCancel,
  autoCompleteDelayMs,
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0); // 0, 1, 2, 3 (3 = completed)
  const [progressPercent, setProgressPercent] = useState(15);
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    // شبیه‌سازی مراحل ساخت ۳ گامی
    const stepDuration = autoCompleteDelayMs ? autoCompleteDelayMs / 3 : 1600;

    const timer1 = setTimeout(() => {
      setCurrentStepIndex(1);
      setProgressPercent(55);
    }, stepDuration);

    const timer2 = setTimeout(() => {
      setCurrentStepIndex(2);
      setProgressPercent(88);
    }, stepDuration * 2);

    const timer3 = setTimeout(() => {
      setCurrentStepIndex(3);
      setProgressPercent(100);
      setIsDone(true);
    }, stepDuration * 3);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, [autoCompleteDelayMs]);

  return (
    <div className="w-full flex-1 flex flex-col justify-between py-4 sm:py-8 md:py-12 pb-24 md:pb-8 animate-in fade-in duration-300">
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Step Indicator Header - Max 3 steps flow */}
        <div className="flex items-center justify-center gap-2 mb-4 sm:mb-6 text-xs font-medium text-[#717873]">
          <span className="text-[#0E7A5F] font-medium">۱. ورود آیدی</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#0E7A5F] text-[#FAF7F2] font-bold text-xs">
            ۲
          </span>
          <span className="text-[#0E7A5F] font-bold">استخراج و ساخت</span>
          <span className="text-[#DDE2DF]">←</span>
          <span className="text-[#717873]">۳. پیش‌نمایش</span>
        </div>

        {/* Hero Section */}
        <div className="text-center max-w-xl mx-auto mb-4 sm:mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6F4F0] border border-[#0E7A5F]/20 text-[11px] sm:text-xs font-medium text-[#0E7A5F] mb-2 sm:mb-3">
            <Sparkles className="w-3.5 h-3.5 text-[#0E7A5F] animate-spin" />
            <span>پردازش هوشمند کاتالوگ و بیو</span>
          </div>

          <h1 className="text-xl sm:text-3xl font-extrabold text-[#1E1E1E] tracking-tight mb-1 sm:mb-2">
            ساخت وب‌سایت برای{' '}
            <span className="text-[#0E7A5F] font-mono" dir="ltr">
              @{handle}
            </span>
          </h1>
          <p className="text-xs sm:text-base text-[#4A504C] leading-relaxed">
            اطلاعات پیج دریافت شده و چیدمان ادیتوریال PWA در حال کامپایل نهایی است.
          </p>
        </div>

        {/* Progress Bar Card */}
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 sm:p-7 shadow-card mb-4 sm:mb-6 transition-all">
          
          {/* Percentage & Status line */}
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs sm:text-sm font-bold text-[#1E1E1E] flex items-center gap-1.5 sm:gap-2">
              {!isDone ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0E7A5F] animate-spin" />
                  <span>مرحله {toPersianDigits(Math.min(currentStepIndex + 1, 3))} از {toPersianDigits(3)}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#0E7A5F]" />
                  <span className="text-[#0E7A5F]">ساخت وب‌سایت با موفقیت تکمیل شد</span>
                </>
              )}
            </span>
            <span className="text-sm sm:text-base font-bold text-[#0E7A5F] font-mono" dir="ltr">
              {toPersianDigits(progressPercent)}٪
            </span>
          </div>

          {/* Real Animated Progress Bar */}
          <div className="w-full h-2 sm:h-2.5 bg-[#FAF7F2] rounded-full overflow-hidden border border-[#E8E2D8]">
            <div 
              className="h-full bg-[#0E7A5F] rounded-full transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* 3 Step Timeline */}
          <div className="mt-4 sm:mt-6 space-y-2.5 sm:space-y-4">
            {STEPS.map((step, idx) => {
              const isStepDone = currentStepIndex > idx;
              const isStepActive = currentStepIndex === idx && !isDone;
              const StepIcon = step.icon;

              return (
                <div 
                  key={step.id}
                  className={`flex items-start gap-2.5 sm:gap-3.5 p-2.5 sm:p-4 rounded-xl border transition-all duration-300 ${
                    isStepActive
                      ? 'bg-[#E6F4F0]/40 border-[#0E7A5F]/40 shadow-xs ring-1 ring-[#0E7A5F]/20'
                      : isStepDone
                      ? 'bg-[#FFFFFF] border-[#E8E2D8]'
                      : 'bg-[#FAF7F2]/60 border-[#E8E2D8]/50 opacity-60'
                  }`}
                >
                  {/* Status Indicator Icon */}
                  <div className="mt-0.5 shrink-0">
                    {isStepDone ? (
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#0E7A5F] text-[#FAF7F2] flex items-center justify-center">
                        <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </div>
                    ) : isStepActive ? (
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#E6F4F0] text-[#0E7A5F] border border-[#0E7A5F] flex items-center justify-center">
                        <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                      </div>
                    ) : (
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#FAF7F2] border border-[#DDE2DF] text-[#717873] flex items-center justify-center">
                        <Circle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </div>
                    )}
                  </div>

                  {/* Step Description */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 sm:mb-1">
                      <span className={`text-xs sm:text-sm font-bold ${
                        isStepActive ? 'text-[#0E7A5F]' : isStepDone ? 'text-[#1E1E1E]' : 'text-[#717873]'
                      }`}>
                        {step.title}
                      </span>
                      {isStepDone && (
                        <span className="text-[10px] sm:text-[11px] font-medium text-[#0E7A5F] bg-[#E6F4F0] px-1.5 sm:px-2 py-0.5 rounded-md">
                          تکمیل شد
                        </span>
                      )}
                      {isStepActive && (
                        <span className="text-[10px] sm:text-[11px] font-medium text-[#0E7A5F] bg-[#E6F4F0] px-1.5 sm:px-2 py-0.5 rounded-md animate-pulse">
                          در حال اجرا...
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#4A504C] leading-relaxed">
                      {step.description}
                    </p>
                  </div>

                  {/* Category / Visual Icon */}
                  <div className="hidden sm:flex items-center justify-center w-8 h-8 rounded-lg bg-[#FAF7F2] border border-[#E8E2D8] text-[#717873] shrink-0">
                    <StepIcon className="w-4 h-4" />
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* Bottom Actions Card - Single Clear Primary CTA when done or cancel */}
        <div className="max-w-xl mx-auto flex flex-col sm:flex-row items-center gap-3">
          {isDone ? (
            <button
              onClick={onComplete}
              className="w-full h-12 sm:h-13 min-h-[48px] px-6 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-sm sm:text-base shadow-floating hover:shadow-hover transition-all duration-150 flex items-center justify-center gap-2 group cursor-pointer"
            >
              <span>مشاهده پیش‌نمایش زنده</span>
              <ArrowLeft className="w-5 h-5 transition-transform duration-200 group-hover:-translate-x-1" />
            </button>
          ) : (
            <div className="w-full flex items-center justify-between gap-3 px-1">
              <span className="text-xs text-[#717873] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#0E7A5F] animate-ping"></span>
                <span>در حال آماده‌سازی کامپوننت‌های آفلاین...</span>
              </span>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#717873] hover:text-[#BA1A1A] hover:bg-[#FFF2F2] transition-colors min-h-[44px]"
              >
                <X className="w-4 h-4" />
                <span>انصراف</span>
              </button>
            </div>
          )}
        </div>

      </div>

      {/* Footer info note */}
      <footer className="w-full max-w-3xl mx-auto px-4 text-center mt-4 sm:mt-6">
        <p className="text-[11px] sm:text-xs text-[#717873]">
          فرآیند خودکار شامل استخراج کاتالوگ و اعمال پالت ادیتوریال استاندارد
        </p>
      </footer>
    </div>
  );
};
