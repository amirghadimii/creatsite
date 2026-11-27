import React, { useState } from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface FaqSectionProps {
  config: SiteProjectConfig;
}

export const FaqSection: React.FC<FaqSectionProps> = ({ config }) => {
  const { business } = config;
  const faqs = business.faqs || [];
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (faqs.length === 0) return null;

  return (
    <section id="faq" className="py-14 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full">
      <div className="text-right mb-10">
        <h2
          className="text-2xl sm:text-3xl font-extrabold mb-3"
          style={{ color: 'var(--color-text)' }}
        >
          پرسش‌های متداول
        </h2>
        <p className="text-sm sm:text-base opacity-75" style={{ color: 'var(--color-text)' }}>
          پاسخ به سوالات رایجی که ممکن است قبل از مراجعه برای شما پیش بیاید
        </p>
      </div>

      <div className="space-y-3">
        {faqs.map((faq, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={idx}
              className="rounded-2xl border transition-all overflow-hidden"
              style={{
                backgroundColor: 'var(--color-surface)',
                borderColor: isOpen ? 'var(--color-primary)' : 'rgba(0,0,0,0.06)',
              }}
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full p-5 text-right font-bold text-base flex items-center justify-between gap-4 transition-colors"
                style={{ color: 'var(--color-text)' }}
              >
                <span>{faq.question}</span>
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-transform duration-200"
                  style={{
                    backgroundColor: isOpen ? 'var(--color-primary)' : 'rgba(0,0,0,0.05)',
                    color: isOpen ? '#ffffff' : 'var(--color-text)',
                    transform: isOpen ? 'rotate(180deg)' : 'none',
                  }}
                >
                  ▼
                </span>
              </button>

              {isOpen && (
                <div
                  className="px-5 pb-5 pt-1 text-sm leading-relaxed opacity-85 text-right border-t border-black/5"
                  style={{ color: 'var(--color-text)' }}
                >
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
