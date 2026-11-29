import React, { useState } from 'react';
import { 
  Smartphone, 
  Monitor, 
  Palette, 
  ArrowLeft, 
  Globe, 
  RotateCcw,
  CheckCircle2
} from 'lucide-react';
import { SitePreviewContent } from './SitePreviewContent';
import { CANONICAL_SAMPLE_DATA, type SiteData } from '../lib/canonicalData';

interface LivePreviewScreenProps {
  siteData?: SiteData;
  onGoToStudio: () => void;
  onBack: () => void;
}

export const LivePreviewScreen: React.FC<LivePreviewScreenProps> = ({
  siteData = CANONICAL_SAMPLE_DATA,
  onGoToStudio,
  onBack,
}) => {
  const [viewportMode, setViewportMode] = useState<'mobile' | 'desktop'>('mobile');

  return (
    <div className="w-full flex-1 flex flex-col justify-between py-3 sm:py-6 md:py-8 pb-32 md:pb-8 animate-in fade-in duration-300">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Step Indicator Header - Max 3 steps flow */}
        <div className="flex items-center justify-center gap-2 mb-3 sm:mb-5 text-xs font-medium text-[#717873]">
          <span className="text-[#0E7A5F]">۱. ورود آیدی</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="text-[#0E7A5F]">۲. ساخت کاتالوگ</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#0E7A5F] text-[#FAF7F2] font-bold text-xs">
            ۳
          </span>
          <span className="text-[#0E7A5F] font-bold">پیش‌نمایش زنده</span>
        </div>

        {/* Top Controls Bar with Direct CTA for 1440px desktop */}
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-3 sm:p-4 mb-5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
          
          {/* Site Identity info */}
          <div className="flex items-center gap-2.5 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#E6F4F0] text-[#0E7A5F] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-[#1E1E1E]">{siteData.title}</span>
                  {siteData.isSample && <span className="text-[10px] bg-[#E8E2D8] text-[#4A504C] px-1.5 py-0.5 rounded font-medium">نمونه نمایشی</span>}
                </div>
                <span className="text-xs text-[#717873] font-mono dir-ltr text-right" dir="ltr">
                  {siteData.domain}
                </span>
              </div>
            </div>

            {/* Back button on mobile */}
            <button
              onClick={onBack}
              className="md:hidden inline-flex items-center gap-1 text-xs text-[#717873] hover:text-[#1E1E1E] p-1.5 rounded-lg border border-[#E8E2D8]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تغییر</span>
            </button>
          </div>

          {/* Viewport Toggle (Mobile 375px vs Desktop) */}
          <div className="inline-flex items-center p-1 bg-[#FAF7F2] rounded-xl border border-[#E8E2D8] self-center">
            <button
              onClick={() => setViewportMode('mobile')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[36px] ${
                viewportMode === 'mobile'
                  ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                  : 'text-[#4A504C] hover:text-[#1E1E1E]'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>نمای موبایل (۳۷۵px)</span>
            </button>

            <button
              onClick={() => setViewportMode('desktop')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[36px] ${
                viewportMode === 'desktop'
                  ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                  : 'text-[#4A504C] hover:text-[#1E1E1E]'
              }`}
            >
              <Monitor className="w-4 h-4" />
              <span>نمای دسکتاپ</span>
            </button>
          </div>

          {/* Desktop Direct Primary CTA - Strict Single Path Preview -> Studio -> Publish */}
          <div className="hidden md:flex items-center gap-2.5">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#717873] hover:text-[#1E1E1E] hover:bg-[#FAF7F2] transition-colors min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تغییر آیدی</span>
            </button>

            <button
              onClick={onGoToStudio}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#0E7A5F] hover:bg-[#0A5E49] text-[#FAF7F2] shadow-floating hover:shadow-hover transition-all min-h-[44px] group"
            >
              <Palette className="w-4 h-4" />
              <span>شخصی‌سازی در استودیو</span>
              <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
            </button>
          </div>

        </div>

        {/* Preview Frame Container */}
        <div className="w-full flex items-center justify-center mb-6">
          {viewportMode === 'mobile' ? (
            /* Authentic Mobile Device Frame (375px) */
            <div className="w-[375px] max-w-full bg-[#FFFFFF] rounded-2xl sm:rounded-[36px] sm:border-[8px] sm:border-[#2D312E] border border-[#E8E2D8] shadow-card sm:shadow-2xl overflow-hidden flex flex-col transition-all">
              {/* Speaker / Notch bar on desktop */}
              <div className="hidden sm:flex w-full bg-[#2D312E] h-5 items-center justify-center">
                <div className="w-16 h-1 rounded-full bg-[#4A504C]"></div>
              </div>
              
              {/* Scrollable content area */}
              <div className="h-[480px] overflow-y-auto overflow-x-hidden">
                <SitePreviewContent siteData={siteData} activePaletteHex={siteData.themeColor} templateId={siteData.template} visibleSections={siteData.sections} />
              </div>

              {/* Bottom bar pill on desktop */}
              <div className="hidden sm:flex w-full bg-[#2D312E] h-4 items-center justify-center">
                <div className="w-24 h-1 rounded-full bg-[#4A504C]"></div>
              </div>
            </div>
          ) : (
            /* Desktop Browser Mockup Frame (Responsive Wide) */
            <div className="w-full max-w-4xl bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] shadow-2xl overflow-hidden flex flex-col transition-all">
              {/* Browser Header Bar */}
              <div className="w-full bg-[#FAF7F2] border-b border-[#E8E2D8] px-4 py-2 flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#BA1A1A]/70"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-[#814400]/70"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-[#0E7A5F]/70"></div>
                </div>
                {/* Fake URL Bar */}
                <div className="flex-1 max-w-md mx-auto bg-[#FFFFFF] rounded-lg border border-[#E8E2D8] px-3 py-1 flex items-center gap-2 text-xs text-[#717873] font-mono" dir="ltr">
                  <Globe className="w-3.5 h-3.5 text-[#0E7A5F]" />
                  <span className="truncate">https://{siteData.domain}</span>
                </div>
              </div>

              {/* Scrollable desktop content */}
              <div className="h-[480px] overflow-y-auto overflow-x-hidden">
                <SitePreviewContent siteData={siteData} activePaletteHex={siteData.themeColor} templateId={siteData.template} visibleSections={siteData.sections} />
              </div>
            </div>
          )}
        </div>

        {/* Bottom CTA Bar on Desktop */}
        <div className="hidden md:flex max-w-md mx-auto items-center justify-center gap-3">
          <button
            onClick={onGoToStudio}
            className="w-full h-12 min-h-[48px] px-6 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-sm shadow-floating hover:shadow-hover transition-all duration-150 flex items-center justify-center gap-2 group cursor-pointer"
          >
            <Palette className="w-4 h-4" />
            <span>شخصی‌سازی در استودیو</span>
            <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
          </button>
        </div>

      </div>

      {/* Mobile Floating Sticky CTA Dock (directly above bottom nav) */}
      <div className="md:hidden fixed bottom-14 left-0 right-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#E8E2D8] p-3 px-4 shadow-lg">
        <button
          onClick={onGoToStudio}
          className="w-full h-12 min-h-[48px] px-4 rounded-xl bg-[#0E7A5F] active:bg-[#0A5E49] text-[#FAF7F2] font-bold text-sm flex items-center justify-center gap-2 shadow-floating"
        >
          <Palette className="w-4 h-4" />
          <span>شخصی‌سازی در استودیو</span>
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Footer info note */}
      <footer className="w-full max-w-4xl mx-auto px-4 text-center mt-4">
        <p className="text-[11px] text-[#717873]">
          پیش‌نمایش زنده با استانداردهای وب‌اپلیکیشن مستقل (PWA) و پشتیبانی کامل آفلاین
        </p>
      </footer>
    </div>
  );
};
