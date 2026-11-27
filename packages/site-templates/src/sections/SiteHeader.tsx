import React, { useState } from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface SiteHeaderProps {
  config: SiteProjectConfig;
  onBookingClick?: () => void;
}

export const SiteHeader: React.FC<SiteHeaderProps> = ({ config, onBookingClick }) => {
  const { business } = config;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: 'خانه', href: '#' },
    { label: 'خدمات', href: '#services' },
    { label: 'گالری', href: '#gallery' },
    { label: 'سوالات متداول', href: '#faq' },
    { label: 'تماس با ما', href: '#contact' },
  ];

  return (
    <header
      className="sticky top-0 z-40 w-full backdrop-blur-md border-b transition-colors"
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        borderColor: 'rgba(0,0,0,0.06)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        {/* Right side: Brand Identity + Navigation Menu (قانون ثابت برند اپوبینو: راست‌چین بودن کامل منو) */}
        <div className="flex items-center gap-8">
          {/* Logo & Brand Name */}
          <a href="#" className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full overflow-hidden border border-black/10 shadow-sm bg-gray-50 flex-shrink-0">
              <img
                src={business.logo || '/placeholder-logo.webp'}
                alt={business.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="text-right">
              <span
                className="block text-base sm:text-lg font-black tracking-tight"
                style={{ color: 'var(--color-text)' }}
              >
                {business.name}
              </span>
              <span className="block text-[11px] opacity-70" style={{ color: 'var(--color-text)' }}>
                @{business.handle.replace('@', '')}
              </span>
            </div>
          </a>

          {/* Desktop Right-Aligned Navigation Menu */}
          <nav className="hidden md:flex items-center gap-6 text-right">
            {navLinks.map((link, idx) => (
              <a
                key={idx}
                href={link.href}
                className="text-sm font-semibold transition-colors hover:opacity-100 opacity-80"
                style={{ color: 'var(--color-text)' }}
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Left side: Booking CTA Button + Mobile Hamburger */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBookingClick}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow transition-all hover:scale-105"
            style={{ backgroundColor: 'var(--color-primary)' }}
          >
            نوبت‌دهی آنلاین
          </button>

          {/* Mobile Menu Toggle (Right side drawer trigger) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-xl border border-black/10 text-gray-700"
            aria-label="منوی موبایل"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu (Right-Aligned) */}
      {mobileMenuOpen && (
        <div
          className="md:hidden border-t px-4 py-4 space-y-3 bg-white/95 backdrop-blur shadow-lg text-right"
          style={{ borderColor: 'rgba(0,0,0,0.06)' }}
        >
          {navLinks.map((link, idx) => (
            <a
              key={idx}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-bold border-b border-black/5 last:border-0"
              style={{ color: 'var(--color-text)' }}
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onBookingClick?.();
            }}
            className="w-full mt-2 py-3 rounded-xl text-xs font-bold text-white text-center shadow"
            style={{ backgroundColor: 'var(--color-primary)' }}
          >
            نوبت‌دهی آنلاین
          </button>
        </div>
      )}
    </header>
  );
};
