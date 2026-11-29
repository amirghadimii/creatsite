import React from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface HeroSectionProps {
  config: SiteProjectConfig;
  onBookingClick?: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ config, onBookingClick }) => {
  const { business, design } = config;

  return (
    <section className="relative overflow-hidden py-12 md:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Right side in RTL: Brand title & action */}
        <div className="lg:col-span-7 flex flex-col items-start text-right">
          {business.vertical && (
            <span
              className="inline-block px-3 py-1 rounded-full text-xs font-semibold tracking-wide mb-4 shadow-sm"
              style={{
                backgroundColor: 'var(--color-primary)',
                color: '#ffffff',
              }}
            >
              {business.brandTone || 'خدمات حرفه‌ای'}
            </span>
          )}

          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-snug mb-4"
            style={{ color: 'var(--color-text)' }}
          >
            {business.name}
          </h1>

          <p
            className="text-base sm:text-lg lg:text-xl font-normal leading-relaxed mb-8 max-w-2xl opacity-90"
            style={{ color: 'var(--color-text)' }}
          >
            {business.tagline || business.about}
          </p>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onBookingClick}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl font-bold text-sm sm:text-base text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] text-center"
              style={{ backgroundColor: 'var(--color-primary)' }}
            >
              دریافت نوبت و مشاوره
            </button>

            {business.whatsapp && (
              <a
                href={business.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl font-semibold text-sm sm:text-base border transition-all text-center flex items-center justify-center gap-2"
                style={{
                  borderColor: 'var(--color-primary)',
                  color: 'var(--color-text)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                <span>پیام در واتساپ</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </a>
            )}
          </div>
        </div>

        {/* Left side in RTL: Hero Image with local rendering */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="relative w-full max-w-md aspect-square rounded-2xl overflow-hidden shadow-2xl border-4 border-white/20">
            <img
              src={business.heroImage || business.logo || '/placeholder-hero.webp'}
              alt={business.name}
              loading="eager"
              className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
