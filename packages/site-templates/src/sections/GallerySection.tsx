import React, { useState } from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface GallerySectionProps {
  config: SiteProjectConfig;
}

export const GallerySection: React.FC<GallerySectionProps> = ({ config }) => {
  const { business } = config;
  const gallery = business.gallery || [];
  const [activeImage, setActiveImage] = useState<string | null>(null);

  if (gallery.length === 0) return null;

  return (
    <section id="gallery" className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      <div className="text-right mb-10">
        <h2
          className="text-2xl sm:text-3xl font-extrabold mb-3"
          style={{ color: 'var(--color-text)' }}
        >
          گالری نمونه‌کارها و تصاویر
        </h2>
        <p className="text-sm sm:text-base opacity-75 max-w-2xl" style={{ color: 'var(--color-text)' }}>
          منتخبی از رضایت مراجعین، جزئیات خدمات و محیط حرفه‌ای مجموعه
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {gallery.map((imgSrc, idx) => (
          <div
            key={idx}
            onClick={() => setActiveImage(imgSrc)}
            className="group relative aspect-square rounded-xl overflow-hidden cursor-pointer bg-black/5 border border-black/5 shadow-sm transition-all duration-300 hover:shadow-lg hover:scale-[1.02]"
          >
            <img
              src={imgSrc}
              alt={`${business.name} - تصویر ${idx + 1}`}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <span className="p-2 rounded-full bg-white/80 text-black text-xs font-bold">
                مشاهده
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox Modal */}
      {activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] rounded-2xl overflow-hidden bg-black/40 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveImage(null)}
              className="absolute top-4 left-4 z-10 w-9 h-9 rounded-full bg-black/60 text-white font-bold flex items-center justify-center hover:bg-black/90"
              aria-label="بستن"
            >
              ✕
            </button>
            <img
              src={activeImage}
              alt="بزرگنمایی تصویر"
              className="max-h-[85vh] w-auto object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </section>
  );
};
