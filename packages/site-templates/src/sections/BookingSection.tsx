import React, { useState } from 'react';
import { SiteProjectConfig } from '@instasite/shared';

export interface BookingSectionProps {
  config: SiteProjectConfig;
  selectedServiceTitle?: string;
  onBookingSubmit?: (data: {
    customerName: string;
    customerPhone: string;
    selectedService: string;
    preferredTime: string;
  }) => Promise<void> | void;
}

export const BookingSection: React.FC<BookingSectionProps> = ({
  config,
  selectedServiceTitle,
  onBookingSubmit,
}) => {
  const { business } = config;
  const services = business.services || [];

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedService, setSelectedService] = useState(
    selectedServiceTitle || (services[0]?.title ?? 'مشاوره عمومی')
  );
  const [preferredTime, setPreferredTime] = useState('شیفت عصر (۱۶ تا ۲۰)');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage('لطفاً نام و شماره تماس خود را وارد نمایید.');
      return;
    }

    if (!/^09\d{9}$/.test(customerPhone.trim().replace(/\D/g, ''))) {
      setErrorMessage('لطفاً یک شماره موبایل معتبر (مثال: 09121234567) وارد کنید.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (onBookingSubmit) {
        await onBookingSubmit({
          customerName,
          customerPhone,
          selectedService,
          preferredTime,
        });
      } else {
        // Fallback: Post to local booking API if available
        await fetch('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId: config.projectId,
            customerName,
            customerPhone,
            selectedService,
            preferredTime,
          }),
        }).catch(() => {});
      }

      setIsSuccess(true);

      // باز کردن مستقیم پیام واتساپ برای مالک پیج در صورت وجود واتساپ
      if (business.whatsapp) {
        const textMessage = encodeURIComponent(
          `سلام، درخواست رزرو جدید از طریق سایت:\nنام: ${customerName}\nتلفن: ${customerPhone}\nخدمت: ${selectedService}\nزمان ترجیحی: ${preferredTime}`
        );
        const waUrl = `${business.whatsapp}?text=${textMessage}`;
        window.open(waUrl, '_blank');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'خطایی در ثبت درخواست رخ داد.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="booking" className="py-14 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto w-full">
      <div
        className="rounded-3xl p-6 sm:p-10 border shadow-xl text-right"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'rgba(0,0,0,0.06)',
        }}
      >
        <div className="mb-8">
          <h2
            className="text-2xl sm:text-3xl font-extrabold mb-2"
            style={{ color: 'var(--color-text)' }}
          >
            درخواست مشاوره و ثبت نوبت
          </h2>
          <p className="text-sm opacity-80" style={{ color: 'var(--color-text)' }}>
            اطلاعات خود را وارد کنید تا کارشناسان ما در سریع‌ترین زمان برای هماهنگی با شما تماس بگیرند.
          </p>
        </div>

        {isSuccess ? (
          <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xl font-bold">
              ✓
            </div>
            <h3 className="text-lg font-bold text-emerald-900 dark:text-emerald-100 mb-1">
              درخواست شما با موفقیت ثبت شد
            </h3>
            <p className="text-sm text-emerald-800 dark:text-emerald-200">
              همکاران ما به زودی با شما تماس خواهند گرفت. همچنین لینک پیام واتساپ جهت هماهنگی فوری فعال گردید.
            </p>
            <button
              type="button"
              onClick={() => setIsSuccess(false)}
              className="mt-4 px-4 py-2 rounded-xl text-xs font-bold bg-white text-emerald-800 border border-emerald-300"
            >
              ثبت درخواست دیگر
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium border border-red-200">
                {errorMessage}
              </div>
            )}

            <div>
              <label
                className="block text-xs font-bold mb-1.5 opacity-90"
                style={{ color: 'var(--color-text)' }}
              >
                نام و نام خانوادگی
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="مثال: علی رضایی"
                className="w-full px-4 py-3 rounded-xl border text-sm outline-none transition-all focus:ring-2 focus:ring-offset-1 text-right"
                style={{
                  backgroundColor: 'var(--color-bg)',
                  borderColor: 'rgba(0,0,0,0.12)',
                  color: 'var(--color-text)',
                }}
              />
            </div>

            <div>
              <label
                className="block text-xs font-bold mb-1.5 opacity-90"
                style={{ color: 'var(--color-text)' }}
              >
                شماره موبایل جهت هماهنگی
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="09121234567"
                dir="ltr"
                className="w-full px-4 py-3 rounded-xl border text-sm outline-none transition-all focus:ring-2 focus:ring-offset-1 text-right"
                style={{
                  backgroundColor: 'var(--color-bg)',
                  borderColor: 'rgba(0,0,0,0.12)',
                  color: 'var(--color-text)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  className="block text-xs font-bold mb-1.5 opacity-90"
                  style={{ color: 'var(--color-text)' }}
                >
                  خدمت مورد نظر
                </label>
                <select
                  value={selectedService}
                  onChange={(e) => setSelectedService(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border text-sm outline-none text-right"
                  style={{
                    backgroundColor: 'var(--color-bg)',
                    borderColor: 'rgba(0,0,0,0.12)',
                    color: 'var(--color-text)',
                  }}
                >
                  {services.length > 0 ? (
                    services.map((s) => (
                      <option key={s.id} value={s.title}>
                        {s.title}
                      </option>
                    ))
                  ) : (
                    <option value="مشاوره عمومی">مشاوره عمومی</option>
                  )}
                </select>
              </div>

              <div>
                <label
                  className="block text-xs font-bold mb-1.5 opacity-90"
                  style={{ color: 'var(--color-text)' }}
                >
                  زمان پیشنهادی حضور
                </label>
                <select
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border text-sm outline-none text-right"
                  style={{
                    backgroundColor: 'var(--color-bg)',
                    borderColor: 'rgba(0,0,0,0.12)',
                    color: 'var(--color-text)',
                  }}
                >
                  <option value="شیفت صبح (۹ تا ۱۳)">شیفت صبح (۹ تا ۱۳)</option>
                  <option value="شیفت عصر (۱۶ تا ۲۰)">شیفت عصر (۱۶ تا ۲۰)</option>
                  <option value="اولین نوبت خالی">اولین نوبت خالی</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-4 py-3.5 rounded-xl font-bold text-sm text-white shadow-lg transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
              style={{ backgroundColor: 'var(--color-primary)' }}
            >
              {isSubmitting ? 'در حال ارسال...' : 'تایید و ثبت نوبت'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};
