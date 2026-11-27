import React, { useState } from 'react';
import { 
  Palette, 
  LayoutTemplate, 
  Eye, 
  ArrowLeft, 
  ChevronRight, 
  Check, 
  Sliders, 
  Type, 
  Sparkles
} from 'lucide-react';
import { SitePreviewContent, type VisibleSections } from './SitePreviewContent';
import { CANONICAL_SAMPLE_DATA, STUDIO_PALETTES, type SiteData } from '../lib/canonicalData';

interface StudioScreenProps {
  siteData: SiteData;
  onGoToPublish: (updatedData: SiteData) => void;
  onBack: () => void;
}

export const StudioScreen: React.FC<StudioScreenProps> = ({
  siteData = CANONICAL_SAMPLE_DATA,
  onGoToPublish,
  onBack,
}) => {
  // پالت فعال (پیش‌فرض زمردی)
  const [activePalette, setActivePalette] = useState<string>(siteData.themeColor || '#0E7A5F');

  // قالب فعال (پیش‌فرض ادیتوریال کلاسیک برنده Variant A)
  const [activeTemplate, setActiveTemplate] = useState<'editorial' | 'minimal' | 'catalog'>('editorial');

  // تاگل بخش‌ها
  const [sections, setSections] = useState<VisibleSections>({
    hero: true,
    menu: true,
    contact: true,
    about: true,
  });

  // ادیت زنده متون
  const [customTitle, setCustomTitle] = useState(siteData.title);
  const [customBio, setCustomBio] = useState(siteData.bio);

  // تب موبایل (در عرض‌های زیر ۱۰۲۴px)
  const [mobileTab, setMobileTab] = useState<'preview' | 'palettes' | 'templates'>('preview');

  const handleToggleSection = (key: keyof VisibleSections) => {
    setSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleNextStep = () => {
    onGoToPublish({
      ...siteData,
      title: customTitle,
      bio: customBio,
      themeColor: activePalette,
    });
  };

  return (
    <div className="w-full flex-1 flex flex-col justify-between py-3 sm:py-6 md:py-8 pb-32 md:pb-8 animate-in fade-in duration-300">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Step Indicator Header - Max 3 steps flow */}
        <div className="flex items-center justify-center gap-2 mb-3 sm:mb-5 text-xs font-medium text-[#717873]">
          <span className="text-[#0E7A5F]">۱. ورود آیدی</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="text-[#0E7A5F]">۲. استخراج و ساخت</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#0E7A5F] text-[#FAF7F2] font-bold text-xs">
            ۴
          </span>
          <span className="text-[#0E7A5F] font-bold">استودیو شخصی‌سازی</span>
        </div>

        {/* Top Header Bar */}
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-3 sm:p-4 mb-5 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-[#717873] hover:text-[#1E1E1E] hover:bg-[#FAF7F2] transition-colors min-h-[44px]"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="hidden sm:inline">بازگشت به پیش‌نمایش</span>
              <span className="sm:hidden">بازگشت</span>
            </button>
            <div className="h-4 w-px bg-[#E8E2D8] hidden sm:block"></div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-[#1E1E1E] flex items-center gap-1.5">
                <span>استودیو سفارشی‌سازی</span>
                <span className="text-[10px] bg-[#E6F4F0] text-[#0E7A5F] px-1.5 py-0.5 rounded font-medium">سه‌ستونه</span>
              </h1>
              <span className="text-[11px] text-[#717873] hidden sm:inline">تغییرات به صورت لحظه‌ای در پیش‌نمایش وسط اعمال می‌شوند</span>
            </div>
          </div>

          {/* Desktop Single Primary Action Button */}
          <button
            onClick={handleNextStep}
            className="hidden md:inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#0E7A5F] hover:bg-[#0A5E49] text-[#FAF7F2] shadow-floating hover:shadow-hover transition-all min-h-[44px] group cursor-pointer"
          >
            <span>مرحله بعد: انتشار وب‌سایت</span>
            <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
          </button>
        </div>

        {/* Mobile Tab Switcher (Under 1024px) */}
        <div className="lg:hidden flex items-center p-1 bg-[#FFFFFF] rounded-xl border border-[#E8E2D8] mb-4 shadow-xs">
          <button
            onClick={() => setMobileTab('preview')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
              mobileTab === 'preview'
                ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                : 'text-[#4A504C] hover:text-[#1E1E1E]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>پیش‌نمایش زنده</span>
          </button>

          <button
            onClick={() => setMobileTab('palettes')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
              mobileTab === 'palettes'
                ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                : 'text-[#4A504C] hover:text-[#1E1E1E]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>پالت و بخش‌ها</span>
          </button>

          <button
            onClick={() => setMobileTab('templates')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
              mobileTab === 'templates'
                ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                : 'text-[#4A504C] hover:text-[#1E1E1E]'
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>قالب‌ها</span>
          </button>
        </div>

        {/* Three Column Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          
          {/* COLUMN 1: Templates Selection (Right in RTL, Span 3) */}
          <div className={`lg:col-span-3 space-y-4 ${
            mobileTab !== 'templates' ? 'hidden lg:block' : 'block'
          }`}>
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-3 text-sm font-bold text-[#1E1E1E]">
                <LayoutTemplate className="w-4 h-4 text-[#0E7A5F]" />
                <span>قالب‌های طراحی</span>
              </div>
              <p className="text-xs text-[#717873] leading-relaxed mb-4">
                انتخاب سبک چیدمان بصری وب‌اپلیکیشن
              </p>

              <div className="space-y-3">
                {/* Template 1: Editorial Classic (Winner) */}
                <div 
                  onClick={() => setActiveTemplate('editorial')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                    activeTemplate === 'editorial'
                      ? 'border-[#0E7A5F] bg-[#E6F4F0]/30 shadow-xs ring-1 ring-[#0E7A5F]/20'
                      : 'border-[#E8E2D8] hover:border-[#D5CDBD] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-[#1E1E1E]">ادیتوریال کلاسیک</span>
                    <span className="text-[10px] font-bold text-[#0E7A5F] bg-[#E6F4F0] px-1.5 py-0.5 rounded">
                      پیشنهادی
                    </span>
                  </div>
                  <p className="text-[11px] text-[#717873] leading-relaxed mb-2">
                    تایپوگرافی برجسته، کاتالوگ کارتی شیک و چیدمان ادیتوریال
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#0E7A5F] font-semibold">
                    {activeTemplate === 'editorial' && <Check className="w-3.5 h-3.5" />}
                    <span>{activeTemplate === 'editorial' ? 'قالب فعال' : 'انتخاب این قالب'}</span>
                  </div>
                </div>

                {/* Template 2: Modern Minimal */}
                <div 
                  onClick={() => setActiveTemplate('minimal')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                    activeTemplate === 'minimal'
                      ? 'border-[#0E7A5F] bg-[#E6F4F0]/30 shadow-xs ring-1 ring-[#0E7A5F]/20'
                      : 'border-[#E8E2D8] hover:border-[#D5CDBD] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-[#1E1E1E]">مدرن مینیمال</span>
                  </div>
                  <p className="text-[11px] text-[#717873] leading-relaxed mb-2">
                    خطوط مرزی باریک، تمرکز بر سادگی محتوا و المان‌های تمیز
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#0E7A5F] font-semibold">
                    {activeTemplate === 'minimal' && <Check className="w-3.5 h-3.5" />}
                    <span>{activeTemplate === 'minimal' ? 'قالب فعال' : 'انتخاب این قالب'}</span>
                  </div>
                </div>

                {/* Template 3: Catalog Focus */}
                <div 
                  onClick={() => setActiveTemplate('catalog')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                    activeTemplate === 'catalog'
                      ? 'border-[#0E7A5F] bg-[#E6F4F0]/30 shadow-xs ring-1 ring-[#0E7A5F]/20'
                      : 'border-[#E8E2D8] hover:border-[#D5CDBD] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-[#1E1E1E]">کاتالوگ متمرکز</span>
                  </div>
                  <p className="text-[11px] text-[#717873] leading-relaxed mb-2">
                    تمرکز فوری بر معرفی دسته‌بندی‌ها و لیست منوی محصولات
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-[#0E7A5F] font-semibold">
                    {activeTemplate === 'catalog' && <Check className="w-3.5 h-3.5" />}
                    <span>{activeTemplate === 'catalog' ? 'قالب فعال' : 'انتخاب این قالب'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* COLUMN 2: Interactive Live Preview (Center, Span 6) */}
          <div className={`lg:col-span-6 flex flex-col items-center justify-center ${
            mobileTab !== 'preview' ? 'hidden lg:flex' : 'flex'
          }`}>
            <div className="w-full bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-3 shadow-xs mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-[#1E1E1E] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0E7A5F]" />
                <span>پیش‌نمایش تعاملی زنده</span>
              </span>
              <span className="text-[10px] bg-[#E8E2D8] text-[#4A504C] px-2 py-0.5 rounded font-medium">
                به‌روزرسانی آنی
              </span>
            </div>

            {/* Simulated Phone Frame for Preview */}
            <div className="w-[375px] max-w-full bg-[#FFFFFF] rounded-2xl sm:rounded-[36px] sm:border-[8px] sm:border-[#2D312E] border border-[#E8E2D8] shadow-2xl overflow-hidden flex flex-col transition-all">
              <div className="hidden sm:flex w-full bg-[#2D312E] h-5 items-center justify-center">
                <div className="w-16 h-1 rounded-full bg-[#4A504C]"></div>
              </div>

              {/* Scrollable live preview content */}
              <div className="h-[490px] overflow-y-auto overflow-x-hidden">
                <SitePreviewContent 
                  siteData={siteData}
                  activePaletteHex={activePalette}
                  visibleSections={sections}
                  customTitle={customTitle}
                  customBio={customBio}
                  templateId={activeTemplate}
                />
              </div>

              <div className="hidden sm:flex w-full bg-[#2D312E] h-4 items-center justify-center">
                <div className="w-24 h-1 rounded-full bg-[#4A504C]"></div>
              </div>
            </div>
          </div>

          {/* COLUMN 3: Palettes, Section Toggles & Live Edit (Left in RTL, Span 3) */}
          <div className={`lg:col-span-3 space-y-4 ${
            mobileTab !== 'palettes' ? 'hidden lg:block' : 'block'
          }`}>
            
            {/* Studio Palettes Card (Exact 4 hex colors) */}
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-2 text-sm font-bold text-[#1E1E1E]">
                <Palette className="w-4 h-4 text-[#0E7A5F]" />
                <span>پالت‌های رنگی استودیو</span>
              </div>
              <p className="text-xs text-[#717873] leading-relaxed mb-3">
                ۴ پالت اختصاصی دیزاین هماهنگ با هویت کسب‌وکار
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                {STUDIO_PALETTES.map((pal) => {
                  const isSelected = activePalette === pal.hex;
                  return (
                    <button
                      key={pal.key}
                      type="button"
                      onClick={() => setActivePalette(pal.hex)}
                      className={`p-2.5 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all min-h-[58px] ${
                        isSelected
                          ? 'border-[#0E7A5F] bg-[#FAF7F2] shadow-xs'
                          : 'border-[#E8E2D8] hover:border-[#D5CDBD] bg-[#FFFFFF]'
                      }`}
                    >
                      <div 
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#FAF7F2] shadow-xs"
                        style={{ backgroundColor: pal.hex }}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                      <span className="text-[11px] font-bold text-[#1E1E1E] truncate max-w-full">
                        {pal.name}
                      </span>
                      <span className="text-[9px] font-mono text-[#717873]" dir="ltr">
                        {pal.hex}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section Toggles Card */}
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-2 text-sm font-bold text-[#1E1E1E]">
                <Sliders className="w-4 h-4 text-[#0E7A5F]" />
                <span>بخش‌های صفحه</span>
              </div>
              <p className="text-xs text-[#717873] leading-relaxed mb-3">
                نمایش یا پنهان‌سازی اجزای مختلف سایت
              </p>

              <div className="space-y-2.5">
                <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#FAF7F2] cursor-pointer text-xs font-semibold text-[#1E1E1E]">
                  <span>بخش هیرو و بیوگرافی</span>
                  <input
                    type="checkbox"
                    checked={sections.hero}
                    onChange={() => handleToggleSection('hero')}
                    className="w-4 h-4 rounded text-[#0E7A5F] accent-[#0E7A5F] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#FAF7F2] cursor-pointer text-xs font-semibold text-[#1E1E1E]">
                  <span>کاتالوگ و منوی محصولات</span>
                  <input
                    type="checkbox"
                    checked={sections.menu}
                    onChange={() => handleToggleSection('menu')}
                    className="w-4 h-4 rounded text-[#0E7A5F] accent-[#0E7A5F] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#FAF7F2] cursor-pointer text-xs font-semibold text-[#1E1E1E]">
                  <span>اطلاعات تماس و نشانی</span>
                  <input
                    type="checkbox"
                    checked={sections.contact}
                    onChange={() => handleToggleSection('contact')}
                    className="w-4 h-4 rounded text-[#0E7A5F] accent-[#0E7A5F] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#FAF7F2] cursor-pointer text-xs font-semibold text-[#1E1E1E]">
                  <span>داستان ما (درباره کسب‌وکار)</span>
                  <input
                    type="checkbox"
                    checked={sections.about}
                    onChange={() => handleToggleSection('about')}
                    className="w-4 h-4 rounded text-[#0E7A5F] accent-[#0E7A5F] cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Live Text Editing Card */}
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-2 text-sm font-bold text-[#1E1E1E]">
                <Type className="w-4 h-4 text-[#0E7A5F]" />
                <span>ویرایش سریع متن‌ها</span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#717873] mb-1">
                    نام کسب‌وکار:
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E8E2D8] text-xs font-bold text-[#1E1E1E] bg-[#FAF7F2] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#0E7A5F]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#717873] mb-1">
                    متن بیوگرافی:
                  </label>
                  <textarea
                    rows={2}
                    value={customBio}
                    onChange={(e) => setCustomBio(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E8E2D8] text-xs text-[#1E1E1E] bg-[#FAF7F2] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#0E7A5F] resize-none leading-relaxed"
                  />
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* Mobile Floating Sticky CTA (directly above bottom nav) */}
      <div className="lg:hidden fixed bottom-14 left-0 right-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#E8E2D8] p-3 px-4 shadow-lg">
        <button
          onClick={handleNextStep}
          className="w-full h-12 min-h-[48px] px-4 rounded-xl bg-[#0E7A5F] active:bg-[#0A5E49] text-[#FAF7F2] font-bold text-sm flex items-center justify-center gap-2 shadow-floating cursor-pointer"
        >
          <span>مرحله بعد: انتشار وب‌سایت</span>
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Footer info note */}
      <footer className="w-full max-w-7xl mx-auto px-4 text-center mt-6">
        <p className="text-[11px] text-[#717873]">
          استودیو شخصی‌سازی ادیتوریال — تمامی تغییرات در حافظه محلی ذخیره می‌شوند
        </p>
      </footer>
    </div>
  );
};
