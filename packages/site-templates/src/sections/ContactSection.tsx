import React from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface ContactSectionProps {
  config: SiteProjectConfig;
}

export const ContactSection: React.FC<ContactSectionProps> = ({ config }) => {
  const { business } = config;
  const addresses = business.addresses || [];
  const phones = business.phones || [];

  return (
    <section id="contact" className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="text-right mb-10">
        <h2
          className="text-2xl sm:text-3xl font-extrabold mb-3"
          style={{ color: 'var(--color-text)' }}
        >
          اطلاعات تماس و نشانی
        </h2>
        <p className="text-sm sm:text-base opacity-75 max-w-2xl" style={{ color: 'var(--color-text)' }}>
          برای ارتباط مستقیم یا مراجعه حضوری، اطلاعات شعب و تلفن‌های مجموعه در دسترس شماست
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Addresses */}
        <div
          className="p-6 sm:p-8 rounded-2xl border text-right space-y-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'rgba(0,0,0,0.06)',
          }}
        >
          <h3 className="text-lg font-bold mb-4" style={{ color: 'var(--color-primary)' }}>
            موقعیت شعب
          </h3>
          {addresses.length > 0 ? (
            addresses.map((addr, idx) => (
              <div key={idx} className="pb-4 border-b border-black/5 last:border-0 last:pb-0">
                <span className="inline-block text-xs font-bold px-2.5 py-1 rounded bg-black/5 mb-1.5" style={{ color: 'var(--color-text)' }}>
                  {addr.branch || `شعبه ${idx + 1}`}
                </span>
                <p className="text-sm leading-relaxed opacity-85" style={{ color: 'var(--color-text)' }}>
                  {addr.text}
                </p>
              </div>
            ))
          ) : (
            <p className="text-sm opacity-70" style={{ color: 'var(--color-text)' }}>
              نشانی ثبت‌شده در پیج در دسترس نیست. برای هماهنگی با شماره‌های تماس در ارتباط باشید.
            </p>
          )}
        </div>

        {/* Phones & Socials */}
        <div
          className="p-6 sm:p-8 rounded-2xl border text-right space-y-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'rgba(0,0,0,0.06)',
          }}
        >
          <h3 className="text-lg font-bold mb-4" style={{ color: 'var(--color-primary)' }}>
            راه‌های ارتباطی
          </h3>

          <div className="space-y-3">
            {phones.map((phone, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-black/5">
                <span className="text-xs font-bold opacity-75" style={{ color: 'var(--color-text)' }}>
                  تلفن تماس:
                </span>
                <a
                  href={`tel:${phone}`}
                  dir="ltr"
                  className="text-sm font-extrabold hover:underline"
                  style={{ color: 'var(--color-primary)' }}
                >
                  {phone}
                </a>
              </div>
            ))}

            {business.socials?.instagram && (
              <div className="flex items-center justify-between p-3 rounded-xl bg-black/5">
                <span className="text-xs font-bold opacity-75" style={{ color: 'var(--color-text)' }}>
                  صفحه اینستاگرام:
                </span>
                <a
                  href={`https://instagram.com/${business.socials.instagram.replace('@', '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="text-sm font-extrabold hover:underline"
                  style={{ color: 'var(--color-primary)' }}
                >
                  @{business.socials.instagram.replace('@', '')}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
