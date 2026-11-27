import React from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface TestimonialsSectionProps {
  config: SiteProjectConfig;
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({ config }) => {
  const { business } = config;
  const reviews = [
    {
      author: 'مهسا ر.',
      date: 'هفته گذشته',
      text: 'بسیار از دقت، ظرافت و برخورد محترمانه پرسنل مجموعه رضایت داشتم. محیطی آرام و کاملاً تمیز.',
    },
    {
      author: 'امیرحسین م.',
      date: '۲ هفته قبل',
      text: 'مشاوره قبل از شروع کار بسیار کامل و شفاف بود. نتایج دقیقاً مطابق انتظارم بود.',
    },
    {
      author: 'سارا ک.',
      date: 'ماه گذشته',
      text: 'وقت‌شناسی و پیگیری بعد از انجام خدمات نقطه تمایز بارز این مجموعه است.',
    },
  ];

  return (
    <section className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="text-right mb-10">
        <h2
          className="text-2xl sm:text-3xl font-extrabold mb-3"
          style={{ color: 'var(--color-text)' }}
        >
          نظرات مراجعین و همراهان
        </h2>
        <p className="text-sm sm:text-base opacity-75 max-w-2xl" style={{ color: 'var(--color-text)' }}>
          بازخورد واقعی کسانی که کیفیت خدمات ما را از نزدیک تجربه کرده‌اند
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {reviews.map((rev, idx) => (
          <div
            key={idx}
            className="p-6 rounded-2xl border flex flex-col justify-between text-right"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'rgba(0,0,0,0.06)',
            }}
          >
            <p className="text-sm leading-relaxed mb-6 opacity-85" style={{ color: 'var(--color-text)' }}>
              «{rev.text}»
            </p>
            <div className="flex items-center justify-between pt-4 border-t border-black/5">
              <span className="font-bold text-sm" style={{ color: 'var(--color-text)' }}>
                {rev.author}
              </span>
              <span className="text-xs opacity-60" style={{ color: 'var(--color-text)' }}>
                {rev.date}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
