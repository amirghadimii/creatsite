import React from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface StepsSectionProps {
  config: SiteProjectConfig;
}

export const StepsSection: React.FC<StepsSectionProps> = ({ config }) => {
  const steps = [
    {
      num: '۱',
      title: 'ثبت نوبت یا تماس اولیه',
      desc: 'از طریق فرم رزرو سایت یا واتساپ نوبت مشاوره خود را ثبت کنید.',
    },
    {
      num: '۲',
      title: 'بررسی دقیق و مشاوره تخصصی',
      desc: 'نیازها و شرایط شما به صورت کامل توسط کارشناسان بررسی می‌شود.',
    },
    {
      num: '۳',
      title: 'دریافت باکیفیت‌ترین خدمات',
      desc: 'خدمات مورد نظر شما با جدیدترین استانداردها و بالاترین دقت ارائه می‌گردد.',
    },
  ];

  return (
    <section className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="text-right mb-12">
        <h2
          className="text-2xl sm:text-3xl font-extrabold mb-3"
          style={{ color: 'var(--color-text)' }}
        >
          مراحل مراجعه و دریافت خدمات
        </h2>
        <p className="text-sm sm:text-base opacity-75 max-w-2xl" style={{ color: 'var(--color-text)' }}>
          یک مسیر مشخص و سریع برای رسیدن به بهترین نتیجه
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {steps.map((step, idx) => (
          <div
            key={idx}
            className="relative p-6 rounded-2xl border text-right transition-all hover:shadow-md"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'rgba(0,0,0,0.06)',
            }}
          >
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-xl font-black mb-4 shadow-sm"
              style={{
                backgroundColor: 'var(--color-primary)',
                color: '#ffffff',
              }}
            >
              {step.num}
            </div>
            <h3
              className="text-lg font-bold mb-2"
              style={{ color: 'var(--color-text)' }}
            >
              {step.title}
            </h3>
            <p
              className="text-sm opacity-80 leading-relaxed"
              style={{ color: 'var(--color-text)' }}
            >
              {step.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
