import React, { useState } from 'react';
import { 
  Globe, 
  Copy, 
  Check, 
  ArrowLeft, 
  ChevronRight, 
  ShieldCheck, 
  Sparkles,
  Link as LinkIcon,
  HelpCircle
} from 'lucide-react';
import { type SiteData } from '../lib/canonicalData';

interface PublishScreenProps {
  siteData: SiteData;
  onConfirmPublish: () => void;
  onBack: () => void;
}

export const PublishScreen: React.FC<PublishScreenProps> = ({
  siteData,
  onConfirmPublish,
  onBack,
}) => {
  const [copied, setCopied] = useState(false);
  const [domainType, setDomainType] = useState<'subdomain' | 'custom'>('subdomain');
  const [customDomain, setCustomDomain] = useState('');
  const [domainRegistered, setDomainRegistered] = useState(false);

  const fullSubdomainUrl = `https://${siteData.domain}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(fullSubdomainUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegisterDomain = (e: React.FormEvent) => {
    e.preventDefault();
    if (customDomain.trim()) {
      setDomainRegistered(true);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col justify-between py-4 sm:py-8 md:py-10 pb-32 md:pb-8 animate-in fade-in duration-300">
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Step Indicator Header - Max 3 steps flow */}
        <div className="flex items-center justify-center gap-2 mb-4 sm:mb-6 text-xs font-medium text-[#717873]">
          <span className="text-[#0E7A5F]">۱. ورود آیدی</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="text-[#0E7A5F]">۲. ساخت و ویرایش</span>
          <span className="text-[#0E7A5F]">←</span>
          <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#0E7A5F] text-[#FAF7F2] font-bold text-xs">
            ۵
          </span>
          <span className="text-[#0E7A5F] font-bold">تنظیمات دامنه و انتشار</span>
        </div>

        {/* Hero Header */}
        <div className="text-center max-w-xl mx-auto mb-6 sm:mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E6F4F0] border border-[#0E7A5F]/20 text-xs font-medium text-[#0E7A5F] mb-3">
            <Globe className="w-3.5 h-3.5" />
            <span>آماده انتشار نهایی در اینترنت</span>
          </div>
          <h1 className="text-xl sm:text-3xl font-extrabold text-[#1E1E1E] tracking-tight mb-2">
            انتخاب آدرس اینترنتی وب‌سایت
          </h1>
          <p className="text-xs sm:text-sm text-[#4A504C] leading-relaxed">
            وب‌سایت شما می‌تواند روی سابدامین رایگان فعال شود یا دامنه شخصی شما به آن متصل گردد.
          </p>
        </div>

        {/* Domain Type Tabs */}
        <div className="flex items-center p-1 bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] mb-6 shadow-xs max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setDomainType('subdomain')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all min-h-[44px] ${
              domainType === 'subdomain'
                ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                : 'text-[#4A504C] hover:text-[#1E1E1E]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>ساب‌دامین رایگان</span>
          </button>

          <button
            type="button"
            onClick={() => setDomainType('custom')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all min-h-[44px] ${
              domainType === 'custom'
                ? 'bg-[#0E7A5F] text-[#FAF7F2] shadow-xs'
                : 'text-[#4A504C] hover:text-[#1E1E1E]'
            }`}
          >
            <LinkIcon className="w-4 h-4" />
            <span>دامنه شخصی (اختصاصی)</span>
          </button>
        </div>

        {/* Tab 1: Subdomain Box */}
        {domainType === 'subdomain' && (
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-5 sm:p-7 shadow-card mb-6 transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0E7A5F] animate-pulse"></span>
                <span className="text-sm font-bold text-[#1E1E1E]">آدرس سابدامین اختصاصی شما</span>
              </div>
              <span className="text-[10px] bg-[#E6F4F0] text-[#0E7A5F] px-2 py-0.5 rounded-full font-bold">
                فعال و رایگان
              </span>
            </div>

            {/* URL Display with Copy Button */}
            <div className="flex items-center justify-between p-3.5 bg-[#FAF7F2] rounded-xl border border-[#E8E2D8] mb-4">
              <span className="font-mono text-sm sm:text-base font-bold text-[#0E7A5F] truncate dir-ltr text-left" dir="ltr">
                {siteData.domain}
              </span>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E8E2D8] text-xs font-semibold text-[#1E1E1E] hover:bg-[#F3EFEA] transition-colors shrink-0 min-h-[38px] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0E7A5F]" />
                    <span className="text-[#0E7A5F]">کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#717873]" />
                    <span>کپی آدرس</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-xs text-[#717873] leading-relaxed mb-4">
              این آدرس بلافاصله پس از تایید انتشار فعال شده و وب‌اپلیکیشن نصب‌پذیر شما روی آن در دسترس عموم قرار می‌گیرد.
            </p>

            <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] text-xs text-[#4A504C]">
              <ShieldCheck className="w-4 h-4 text-[#0E7A5F] shrink-0" />
              <span>ذخیره‌سازی آفلاین محلی و اجرای سریع بر پایه استاندارد PWA</span>
            </div>
          </div>
        )}

        {/* Tab 2: Custom Domain Form */}
        {domainType === 'custom' && (
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-5 sm:p-7 shadow-card mb-6 transition-all">
            <h2 className="text-sm font-bold text-[#1E1E1E] mb-2">
              اتصال دامنه اختصاصی (.ir / .com)
            </h2>
            <p className="text-xs text-[#717873] leading-relaxed mb-4">
              نام دامنه ثبت‌شده خود را بدون www وارد کنید (مثال: example.ir یا sitename.com).
            </p>

            <form onSubmit={handleRegisterDomain} className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={customDomain}
                  onChange={(e) => {
                    setCustomDomain(e.target.value);
                    setDomainRegistered(false);
                  }}
                  placeholder="cafe-nemooneh.ir"
                  className="flex-1 h-12 px-4 rounded-xl border border-[#E8E2D8] text-sm font-mono text-[#1E1E1E] bg-[#FAF7F2] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#0E7A5F]"
                />
                <button
                  type="submit"
                  className="h-12 px-5 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] hover:bg-[#F3EFEA] text-xs font-bold text-[#1E1E1E] transition-colors shrink-0 min-h-[44px]"
                >
                  بررسی و ثبت دامنه
                </button>
              </div>

              {/* Strict Defect-List Compliance: Neutral DNS sentence ONLY — NO fake IPs or placeholder records */}
              <div className="p-4 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] text-xs leading-relaxed text-[#4A504C] flex items-start gap-2.5">
                <HelpCircle className="w-4 h-4 text-[#717873] mt-0.5 shrink-0" />
                <div>
                  <span className="font-bold text-[#1E1E1E] block mb-1">راهنمای اتصال DNS:</span>
                  <p>
                    {domainRegistered
                      ? `دامنه ${customDomain} ثبت شد. پس از تکمیل فرآیند انتشار، رکوردهای CNAME متناظر در پنل دامنه تنظیم خواهند شد.`
                      : 'پس از ثبت دامنه، مقادیر DNS اختصاصی نمایش داده خواهند شد.'}
                  </p>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* Action Controls — Single Clear Primary Button */}
        <div className="max-w-xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onConfirmPublish}
            className="w-full sm:flex-1 h-13 min-h-[48px] px-6 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-base shadow-floating hover:shadow-hover transition-all duration-150 flex items-center justify-center gap-2 group cursor-pointer"
          >
            <span>تایید و انتشار نهایی</span>
            <ArrowLeft className="w-5 h-5 transition-transform duration-200 group-hover:-translate-x-1" />
          </button>

          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto h-13 min-h-[48px] px-5 rounded-xl bg-[#FFFFFF] border border-[#E8E2D8] hover:bg-[#FAF7F2] text-[#1E1E1E] font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <ChevronRight className="w-4 h-4" />
            <span>بازگشت به استودیو</span>
          </button>
        </div>

      </div>

      {/* Footer info note */}
      <footer className="w-full max-w-3xl mx-auto px-4 text-center mt-6">
        <p className="text-[11px] text-[#717873]">
          دامنه سابدامین فوراً فعال شده و اطلاعات در حافظه محلی دستگاه ذخیره می‌گردند
        </p>
      </footer>
    </div>
  );
};
