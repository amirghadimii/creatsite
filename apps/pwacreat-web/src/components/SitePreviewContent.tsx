import React from 'react';
import { MapPin, Phone, Clock, Sparkles, Info } from 'lucide-react';
import { CANONICAL_SAMPLE_DATA, type SiteData } from '../lib/canonicalData';
import { formatToman, toPersianDigits } from '../lib/utils';

export interface VisibleSections {
  hero: boolean;
  menu: boolean;
  contact: boolean;
  about: boolean;
}

interface SitePreviewContentProps {
  siteData?: SiteData;
  activePaletteHex?: string;
  visibleSections?: VisibleSections;
  customTitle?: string;
  customBio?: string;
  customAbout?: string;
  templateId?: 'editorial' | 'minimal' | 'catalog';
}

export const SitePreviewContent: React.FC<SitePreviewContentProps> = ({
  siteData = CANONICAL_SAMPLE_DATA,
  activePaletteHex = '#0E7A5F',
  visibleSections = { hero: true, menu: true, contact: true, about: true },
  customTitle,
  customBio,
  customAbout,
  templateId = 'editorial',
}) => {
  const displayTitle = customTitle || siteData.title;
  const displayBio = customBio || siteData.bio;
  const displayAbout = customAbout || 'داستان کافه نمونه از سال ۱۳۹۸ آغاز شد؛ مکانی برای گردهمایی دوستداران قهوه باکیفیت و فضایی اختصاصی برای گفتگو و آرامش در قلب پایتخت.';

  return (
    <div className={`w-full bg-[#FAF7F2] text-[#1E1E1E] min-h-full font-sans antialiased text-right selection:bg-black/10 select-none ${
      templateId === 'minimal' ? 'border-t-4' : ''
    }`} style={{ borderColor: templateId === 'minimal' ? activePaletteHex : undefined }}>
      
      {/* Top Demo Notice Banner */}
      <div 
        className="w-full text-[#FAF7F2] text-[11px] font-medium py-1.5 px-3 flex items-center justify-between transition-colors duration-300"
        style={{ backgroundColor: activePaletteHex }}
      >
        <span className="flex items-center gap-1">
          <Sparkles className="w-3 h-3" />
          <span>طراحی ادیتوریال استاندارد (PWA)</span>
        </span>
        <span className="bg-[#FAF7F2]/20 px-2 py-0.5 rounded text-[10px] font-bold">
          نمونه نمایشی
        </span>
      </div>

      {/* Hero Section */}
      {visibleSections.hero && (
        <div className="px-5 py-6 sm:py-8 border-b border-[#E8E2D8] bg-[#FFFFFF] transition-all">
          <div className="flex items-center gap-3.5 mb-3">
            <div 
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-[#FAF7F2] font-bold text-2xl shadow-xs transition-colors duration-300 shrink-0"
              style={{ backgroundColor: activePaletteHex }}
            >
              {displayTitle.charAt(0)}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#1E1E1E] tracking-tight">
                {displayTitle}
              </h1>
              <p className="text-xs font-mono text-[#717873] dir-ltr text-right" dir="ltr">
                @{siteData.handle}
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-[#4A504C] leading-relaxed mb-4">
            {displayBio}
          </p>

          {/* Action Button inside preview */}
          <div className="flex items-center gap-2">
            {visibleSections.menu && (
              <a
                href="#menu"
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#FAF7F2] shadow-xs transition-colors duration-200"
                style={{ backgroundColor: activePaletteHex }}
              >
                مشاهده منو و کاتالوگ
              </a>
            )}
            {visibleSections.contact && (
              <a
                href="#contact"
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[#FAF7F2] border border-[#E8E2D8] text-[#1E1E1E] hover:bg-[#F3EFEA]"
              >
                تماس و نشانی
              </a>
            )}
          </div>
        </div>
      )}

      {/* About Section */}
      {visibleSections.about && (
        <div className="p-5 sm:p-6 bg-[#FFFFFF] border-b border-[#E8E2D8] transition-all">
          <div className="flex items-center gap-2 mb-2 text-sm font-bold text-[#1E1E1E]">
            <Info className="w-4 h-4 text-[#717873]" />
            <span>داستان ما (درباره کسب‌وکار)</span>
          </div>
          <p className="text-xs text-[#4A504C] leading-relaxed">
            {displayAbout}
          </p>
        </div>
      )}

      {/* Catalog / Menu Section */}
      {visibleSections.menu && (
        <div id="menu" className="p-5 sm:p-6 transition-all">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1E1E1E]">منوی پیشنهادی</h2>
              <span className="text-[11px] text-[#717873]">استخراج‌شده از آخرین محصولات پیج</span>
            </div>
            <span className="text-[10px] bg-[#E8E2D8] text-[#4A504C] px-2 py-0.5 rounded font-medium">
              نمونه نمایشی
            </span>
          </div>

          {/* Items List */}
          <div className="space-y-3">
            {siteData.items.map((item) => (
              <div 
                key={item.id}
                className="p-3.5 rounded-xl bg-[#FFFFFF] border border-[#E8E2D8] flex items-start justify-between gap-3 shadow-xs hover:border-[#D5CDBD] transition-all"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold text-xs sm:text-sm text-[#1E1E1E] truncate">
                      {item.title}
                    </h3>
                    {item.badge && (
                      <span 
                        className="text-[9px] px-1.5 py-0.5 rounded text-[#FAF7F2] font-medium shrink-0"
                        style={{ backgroundColor: activePaletteHex }}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#717873] leading-relaxed mb-2">
                    {item.description}
                  </p>
                  <div className="text-xs font-bold font-mono text-[#1E1E1E]">
                    {formatToman(item.price)}
                  </div>
                </div>

                {/* Thumbnail Placeholder */}
                <div className="w-16 h-16 rounded-lg bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-center text-[#717873] text-[10px] shrink-0 font-medium">
                  تصویر وب‌پکت
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Contact & Location Section */}
      {visibleSections.contact && (
        <div id="contact" className="p-5 sm:p-6 bg-[#FFFFFF] border-t border-[#E8E2D8] transition-all">
          <h2 className="text-sm font-bold text-[#1E1E1E] mb-3">اطلاعات تماس و نشانی</h2>
          
          <div className="space-y-2.5 text-xs text-[#4A504C]">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#717873] mt-0.5 shrink-0" />
              <span className="leading-relaxed">{siteData.address}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#717873] shrink-0" />
              <span className="font-mono text-left dir-ltr" dir="ltr">{toPersianDigits(siteData.phone)}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#717873] shrink-0" />
              <span>همه‌روزه از ساعت ۸:۰۰ صبح الی ۲۳:۰۰</span>
            </div>
          </div>
        </div>
      )}

      {/* Site Footer */}
      <div className="py-4 px-5 text-center bg-[#FAF7F2] border-t border-[#E8E2D8]">
        <p className="text-[10px] text-[#717873]">
          وب‌سایت مستقل <span className="font-semibold text-[#1E1E1E]">{displayTitle}</span> — ساخته‌شده با pwacreatWeb
        </p>
      </div>

    </div>
  );
};
