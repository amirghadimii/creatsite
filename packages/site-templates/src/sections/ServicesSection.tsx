import React from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface ServicesSectionProps {
  config: SiteProjectConfig;
  onSelectService?: (serviceTitle: string) => void;
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({ config, onSelectService }) => {
  const { business } = config;
  const services = business.services || [];

  if (services.length === 0) return null;

  return (
    <section id="services" className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="text-right mb-10">
        <h2
          className="text-2xl sm:text-3xl font-extrabold mb-3"
          style={{ color: 'var(--color-text)' }}
        >
          خدمات و تخصص‌ها
        </h2>
        <p className="text-sm sm:text-base opacity-75 max-w-2xl" style={{ color: 'var(--color-text)' }}>
          ارائه بهترین کیفیت خدمات متناسب با نیازهای شما با بهره‌گیری از تجهیزات استاندارد و تیمی مجرب.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {services.map((service) => (
          <div
            key={service.id}
            className="group rounded-2xl overflow-hidden border transition-all duration-300 hover:shadow-xl hover:-translate-y-1 flex flex-col"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'rgba(0,0,0,0.06)',
            }}
          >
            {service.image && (
              <div className="relative w-full h-48 overflow-hidden bg-gray-100">
                <img
                  src={service.image}
                  alt={service.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
            )}

            <div className="p-6 flex-1 flex flex-col justify-between text-right">
              <div>
                <h3
                  className="text-lg font-bold mb-2 group-hover:opacity-90"
                  style={{ color: 'var(--color-text)' }}
                >
                  {service.title}
                </h3>
                <p
                  className="text-sm leading-relaxed opacity-80"
                  style={{ color: 'var(--color-text)' }}
                >
                  {service.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-black/5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onSelectService?.(service.title)}
                  className="text-xs font-bold transition-colors flex items-center gap-1.5"
                  style={{ color: 'var(--color-primary)' }}
                >
                  <span>درخواست این خدمت</span>
                  <span>←</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
