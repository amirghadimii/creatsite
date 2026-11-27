import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Copy, 
  Check, 
  Share2, 
  Download, 
  Layers, 
  ExternalLink,
  QrCode
} from 'lucide-react';
import QRCode from 'qrcode';
import { type SiteData } from '../lib/canonicalData';

interface PublishSuccessScreenProps {
  siteData: SiteData;
  onGoToDashboard: () => void;
  onViewLiveSite: () => void;
}

export const PublishSuccessScreen: React.FC<PublishSuccessScreenProps> = ({
  siteData,
  onGoToDashboard,
  onViewLiveSite,
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const fullUrl = `https://${siteData.domain}`;

  useEffect(() => {
    // تولید کد QR زنده در حافظه
    QRCode.toDataURL(fullUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0E7A5F',
        light: '#FFFFFF',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.warn('QR generation error:', err));
  }, [fullUrl]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(fullUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: siteData.title,
        text: `وب‌سایت اختصاصی ${siteData.title} در pwacreatWeb`,
        url: fullUrl,
      }).catch(() => {});
    } else {
      handleCopyLink();
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col justify-between py-3 sm:py-8 md:py-10 pb-28 md:pb-8 animate-in fade-in duration-300">
      <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Success Header Badge */}
        <div className="text-center mb-4 sm:mb-8">
          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#E6F4F0] text-[#0E7A5F] border-2 border-[#0E7A5F]/30 flex items-center justify-center mx-auto mb-2 sm:mb-4 shadow-sm">
            <CheckCircle2 className="w-7 h-7 sm:w-9 sm:h-9" />
          </div>
          <h1 className="text-xl sm:text-3xl font-extrabold text-[#1E1E1E] tracking-tight mb-1 sm:mb-2">
            وب‌سایت شما با موفقیت منتشر شد!
          </h1>
          <p className="text-xs sm:text-sm text-[#4A504C] leading-relaxed max-w-md mx-auto">
            وب‌اپلیکیشن مستقل (PWA) کسب‌وکار شما آماده استفاده، نصب و اشتراک‌گذاری با مشتریان است.
          </p>
        </div>

        {/* Published Link Card */}
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 sm:p-6 shadow-card mb-4 sm:mb-6 transition-all">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#717873]">لینک عمومی وب‌سایت:</span>
            <span className="text-[10px] bg-[#E8E2D8] text-[#4A504C] px-2 py-0.5 rounded font-medium">نمونه نمایشی</span>
          </div>

          <div className="flex items-center justify-between p-3 sm:p-3.5 bg-[#FAF7F2] rounded-xl border border-[#E8E2D8] mb-3 sm:mb-4">
            <span className="font-mono text-xs sm:text-base font-bold text-[#0E7A5F] truncate dir-ltr text-left" dir="ltr">
              {fullUrl}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E8E2D8] text-xs font-semibold text-[#1E1E1E] hover:bg-[#F3EFEA] transition-colors min-h-[36px] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0E7A5F]" />
                    <span className="text-[#0E7A5F]">کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#717873]" />
                    <span>کپی لینک</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E8E2D8] text-xs font-semibold text-[#1E1E1E] hover:bg-[#F3EFEA] transition-colors min-h-[36px] cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#717873]" />
                <span className="hidden sm:inline">اشتراک</span>
              </button>
            </div>
          </div>

          {/* QR Code Card */}
          <div className="p-3 sm:p-5 bg-[#FAF7F2] rounded-xl border border-[#E8E2D8] flex flex-col sm:flex-row items-center gap-3 sm:gap-4">
            <div className="w-28 h-28 sm:w-36 sm:h-36 bg-[#FFFFFF] p-1.5 rounded-xl border border-[#E8E2D8] shadow-xs flex items-center justify-center shrink-0">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="کد QR اختصاصی سایت" className="w-full h-full object-contain" />
              ) : (
                <QrCode className="w-12 h-12 text-[#0E7A5F]/40 animate-pulse" />
              )}
            </div>

            <div className="flex-1 text-center sm:text-right">
              <div className="flex items-center justify-center sm:justify-start gap-1.5 mb-1">
                <QrCode className="w-4 h-4 text-[#0E7A5F]" />
                <span className="text-xs sm:text-sm font-bold text-[#1E1E1E]">کارت QR اختصاصی</span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#717873] leading-relaxed mb-2.5">
                کد QR را چاپ کنید یا روی پیشخوان قرار دهید تا مشتریان تنها با اسکن دوربین، بدون نیاز به اپ‌استور به منو و سایت شما دسترسی یابند.
              </p>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`${siteData.handle}-qrcode.png`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E8E2D8] text-[11px] sm:text-xs font-semibold text-[#0E7A5F] hover:bg-[#F3EFEA] transition-colors min-h-[36px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود تصویر باکیفیت QR</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls — Single Clear Primary Button (Go to My Sites Dashboard) */}
        <div className="max-w-xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onGoToDashboard}
            className="w-full sm:flex-1 h-12 sm:h-13 min-h-[48px] px-6 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-sm sm:text-base shadow-floating hover:shadow-hover transition-all duration-150 flex items-center justify-center gap-2 group cursor-pointer"
          >
            <Layers className="w-5 h-5" />
            <span>مشاهده در سایت‌های من</span>
          </button>

          <button
            type="button"
            onClick={onViewLiveSite}
            className="w-full sm:w-auto h-12 sm:h-13 min-h-[48px] px-5 rounded-xl bg-[#FFFFFF] border border-[#E8E2D8] hover:bg-[#FAF7F2] text-[#1E1E1E] font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <ExternalLink className="w-4 h-4 text-[#717873]" />
            <span>مشاهده زنده وب‌سایت</span>
          </button>
        </div>

      </div>

      {/* Footer info note */}
      <footer className="w-full max-w-2xl mx-auto px-4 text-center mt-4">
        <p className="text-[11px] text-[#717873]">
          سایت شما در پایگاه داده محلی ذخیره شده و همواره از بخش «سایت‌های من» قابل ویرایش است
        </p>
      </footer>
    </div>
  );
};
