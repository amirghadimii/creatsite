import React, { useState, useEffect, useCallback } from 'react';
import { 
  Layers, 
  Plus, 
  ExternalLink, 
  Palette, 
  Calendar, 
  Globe, 
  LogOut,
  Smartphone,
  KeyRound,
  Loader2,
  AlertCircle,
  CheckCircle2,
  BookmarkCheck,
  Trash2
} from 'lucide-react';
import { api, projectToSiteData, ApiError } from '../lib/api';
import type { SiteListItem, ApiUser } from '../lib/api-types';
import type { SiteData } from '../lib/canonicalData';
import { 
  toPersianDigits, 
  formatJalaliDate, 
  cleanHandle,
  normalizeIranianMobile,
  normalizePersianNumbers,
} from '../lib/utils';
import { syncSitesToOfflineCache } from '../lib/db';

interface MySitesScreenProps {
  onNewSite: () => void;
  onPreviewSite: (site: SiteData) => void;
  onEditSite: (site: SiteData) => void;
  onLogin?: () => void;
}

export const MySitesScreen: React.FC<MySitesScreenProps> = ({
  onNewSite,
  onPreviewSite,
  onEditSite,
  onLogin,
}) => {
  // Authentication & session state
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<ApiUser | null>(null);

  // Login flow state
  const [loginStep, setLoginStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);

  // Sites dashboard state
  const [sites, setSites] = useState<SiteListItem[]>([]);
  const [sitesLoading, setSitesLoading] = useState(false);
  const [openingSiteId, setOpeningSiteId] = useState<string | null>(null);

  // Claim modal / inline form state
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimTarget, setClaimTarget] = useState('');
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // 1. Check session on mount
  const checkSessionAndLoadSites = useCallback(async () => {
    try {
      setAuthChecking(true);
      const session = await api.checkSession();
      if (session.authenticated && session.user) {
        setAuthenticated(true);
        setCurrentUser(session.user);
        await loadSites();
      } else {
        setAuthenticated(false);
        setCurrentUser(null);
      }
    } catch {
      setAuthenticated(false);
      setCurrentUser(null);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  const loadSites = async () => {
    try {
      setSitesLoading(true);
      const list = await api.getSites();
      setSites(list);
      // Explicit offline cache update without shadowing server truth
      const adaptedList = list.map(projectToSiteData);
      syncSitesToOfflineCache(adaptedList).catch(() => {});
    } catch (err: any) {
      if (err instanceof ApiError && err.isUnauthorized()) {
        setAuthenticated(false);
        setCurrentUser(null);
      } else {
        console.warn('Failed to load sites from server:', err);
      }
    } finally {
      setSitesLoading(false);
    }
  };

  useEffect(() => {
    checkSessionAndLoadSites();
  }, [checkSessionAndLoadSites]);

  // Handle Request OTP
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const normalized = normalizeIranianMobile(phone.trim());
    if (!normalized) {
      setLoginError('شماره موبایل وارد شده معتبر نیست. لطفاً یک شماره موبایل معتبر ایران (مانند ۰۹۱۲۳۴۵۶۷۸۹) وارد کنید.');
      return;
    }

    setLoginLoading(true);
    try {
      await api.requestOtp(normalized);
      setPhone(normalized);
      setLoginStep('otp');
      setOtpCode('');
      setRemainingAttempts(null);
    } catch (err: any) {
      const msg = err.data?.error || err.message || 'خطا در ارسال کد تایید';
      setLoginError(msg);
    } finally {
      setLoginLoading(false);
    }
  };

  // Handle Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanCode = normalizePersianNumbers(otpCode).replace(/\D/g, '').trim();
    if (!cleanCode) {
      setLoginError('لطفاً کد تایید ۶ رقمی را وارد کنید.');
      return;
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      setLoginError('کد تایید باید ۶ رقم باشد.');
      return;
    }

    setLoginLoading(true);
    try {
      const normalizedPhone = normalizeIranianMobile(phone) || phone.trim();
      const res = await api.verifyOtp(normalizedPhone, cleanCode);
      setAuthenticated(true);
      setCurrentUser(res.user);
      setLoginStep('phone');
      setOtpCode('');
      setLoginError(null);
      if (onLogin) onLogin();
      else await loadSites();
    } catch (err: any) {
      const msg = err.data?.error || err.message || 'خطا در بررسی کد تایید';
      setLoginError(msg);
      if (err.data?.remainingAttempts !== undefined) {
        setRemainingAttempts(err.data.remainingAttempts);
      }
    } finally {
      setLoginLoading(false);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignored
    } finally {
      setAuthenticated(false);
      setCurrentUser(null);
      setSites([]);
      setLoginStep('phone');
      setPhone('');
      setOtpCode('');
      setLoginError(null);
    }
  };

  // Handle Site Claim
  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimFeedback(null);
    const cleaned = cleanHandle(claimTarget);
    if (!cleaned) {
      setClaimFeedback({ type: 'error', message: 'لطفاً آیدی پیج مورد نظر را وارد کنید.' });
      return;
    }

    setClaimLoading(true);
    try {
      const res = await api.claimSite(cleaned);
      setClaimFeedback({ type: 'success', message: res.message || `مالکیت پیج @${cleaned} با موفقیت ثبت شد.` });
      setClaimTarget('');
      await loadSites();
      setTimeout(() => setShowClaimForm(false), 2000);
    } catch (err: any) {
      const msg = err.data?.error || err.message || 'خطا در ثبت مالکیت پیج';
      setClaimFeedback({ type: 'error', message: msg });
    } finally {
      setClaimLoading(false);
    }
  };

  // Handle Preview from real API
  const handlePreviewClick = async (siteItem: SiteListItem) => {
    const id = siteItem.projectId || siteItem.id || siteItem.business?.handle;
    setOpeningSiteId(id);
    try {
      const fullConfig = await api.getSite(id);
      const adapted = projectToSiteData(fullConfig);
      onPreviewSite(adapted);
    } catch (err) {
      console.warn('Failed to load full config from API, falling back to summary:', err);
      const adapted = projectToSiteData(siteItem);
      onPreviewSite(adapted);
    } finally {
      setOpeningSiteId(null);
    }
  };

  // Handle Edit from real API
  const handleEditClick = async (siteItem: SiteListItem) => {
    const id = siteItem.projectId || siteItem.id || siteItem.business?.handle;
    setOpeningSiteId(id);
    try {
      const fullConfig = await api.getSite(id);
      const adapted = projectToSiteData(fullConfig);
      onEditSite(adapted);
    } catch (err) {
      console.warn('Failed to load full config from API, falling back to summary:', err);
      const adapted = projectToSiteData(siteItem);
      onEditSite(adapted);
    } finally {
      setOpeningSiteId(null);
    }
  };

  // Handle Delete
  const handleDeleteSite = async (siteItem: SiteListItem) => {
    const id = siteItem.projectId || siteItem.id;
    if (!id) return;
    const confirmed = window.confirm(`آیا از حذف وب‌سایت "${siteItem.business?.name}" اطمینان دارید؟`);
    if (!confirmed) return;

    try {
      await api.deleteSite(id);
      await loadSites();
    } catch (err: any) {
      alert(err.data?.error || err.message || 'خطا در حذف سایت');
    }
  };

  // Checking session spinner
  if (authChecking) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <Loader2 className="w-8 h-8 text-[#0E7A5F] animate-spin mb-3" />
        <span className="text-xs text-[#717873]">در حال بررسی وضعیت ورود...</span>
      </div>
    );
  }

  // ==========================================
  // 1. LOGIN VIEW (When not authenticated)
  // ==========================================
  if (!authenticated) {
    return (
      <div className="w-full flex-1 flex flex-col justify-center items-center py-8 sm:py-16 px-4 animate-in fade-in duration-300">
        <div className="w-full max-w-md mx-auto">
          
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-6 sm:p-8 shadow-card text-right">
            
            {/* Header Icon */}
            <div className="w-14 h-14 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] text-[#0E7A5F] flex items-center justify-center mb-5 shadow-xs">
              {loginStep === 'phone' ? (
                <Smartphone className="w-7 h-7 text-[#0E7A5F]" />
              ) : (
                <KeyRound className="w-7 h-7 text-[#0E7A5F]" />
              )}
            </div>

            {/* Title & Subtitle */}
            <h1 className="text-xl sm:text-2xl font-bold text-[#1E1E1E] mb-2">
              {loginStep === 'phone' ? 'ورود به داشبورد سایت‌ها' : 'تایید کد پیامک‌شده'}
            </h1>
            <p className="text-xs sm:text-sm text-[#4A504C] leading-relaxed mb-6">
              {loginStep === 'phone' ? (
                'برای مشاهده و مدیریت وب‌سایت‌های متصل به حساب خود، شماره همراه خود را وارد نمایید.'
              ) : (
                <span>
                  کد تایید ۶ رقمی به شماره <span className="font-bold text-[#0E7A5F] font-mono dir-ltr">{toPersianDigits(phone)}</span> ارسال شد.
                </span>
              )}
            </p>

            {/* Error Message Box */}
            {loginError && (
              <div className="p-3.5 rounded-xl bg-[#FFF2F2] border border-[#BA1A1A]/20 text-[#BA1A1A] text-xs leading-relaxed flex items-start gap-2 mb-4 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span>{loginError}</span>
                  {remainingAttempts !== null && remainingAttempts > 0 && (
                    <span className="block mt-1 font-bold">
                      فرصت‌های باقیمانده: {toPersianDigits(remainingAttempts)} بار
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Step 1: Phone Form */}
            {loginStep === 'phone' && (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label htmlFor="login-phone" className="block text-xs font-bold text-[#1E1E1E] mb-1.5">
                    شماره موبایل:
                  </label>
                  <input
                    id="login-phone"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (loginError) setLoginError(null);
                    }}
                    placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                    className="w-full h-12 px-4 rounded-xl border border-[#E8E2D8] bg-[#FAF7F2] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#0E7A5F] text-sm font-mono font-bold text-[#1E1E1E] text-left transition-colors"
                    disabled={loginLoading}
                    autoFocus
                  />
                  <span className="text-[11px] text-[#717873] mt-1 block">
                    فرمت‌های مجاز: ۰۹۱۲۳۴۵۶۷۸۹ یا ۹۸۹۱۲۳۴۵۶۷۸۹+
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full h-12 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-sm shadow-floating hover:shadow-hover transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loginLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال ارسال کد...</span>
                    </>
                  ) : (
                    <span>دریافت کد تایید</span>
                  )}
                </button>
              </form>
            )}

            {/* Step 2: OTP Code Form */}
            {loginStep === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-otp" className="block text-xs font-bold text-[#1E1E1E]">
                      کد تایید ۶ رقمی:
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginStep('phone');
                        setLoginError(null);
                      }}
                      className="text-[11px] text-[#0E7A5F] hover:underline"
                    >
                      ویرایش شماره
                    </button>
                  </div>
                  
                  <input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value);
                      if (loginError) setLoginError(null);
                    }}
                    placeholder="• • • • • •"
                    className="w-full h-12 px-4 rounded-xl border border-[#E8E2D8] bg-[#FAF7F2] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#0E7A5F] text-base font-mono font-bold tracking-widest text-[#1E1E1E] text-center transition-colors"
                    disabled={loginLoading}
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full h-12 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] active:scale-[0.99] text-[#FAF7F2] font-bold text-sm shadow-floating hover:shadow-hover transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loginLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال بررسی کد...</span>
                    </>
                  ) : (
                    <span>تایید و ورود به حساب</span>
                  )}
                </button>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={loginLoading}
                    className="text-xs text-[#717873] hover:text-[#0E7A5F] transition-colors"
                  >
                    ارسال مجدد کد تایید
                  </button>
                </div>
              </form>
            )}

            {/* Developer Outbox Notice */}
            <div className="mt-6 pt-4 border-t border-[#E8E2D8]/60 text-[11px] text-[#717873] leading-relaxed">
              <span>در محیط توسعه (Dev Mode)، کد پیامک در فایل </span>
              <code className="text-[#0E7A5F] font-mono bg-[#FAF7F2] px-1 py-0.5 rounded">storage/sms-outbox.json</code>
              <span> ثبت می‌گردد.</span>
            </div>

          </div>

        </div>
      </div>
    );
  }

  // ==========================================
  // 2. AUTHENTICATED DASHBOARD
  // ==========================================
  return (
    <div className="w-full flex-1 flex flex-col justify-between py-4 sm:py-8 md:py-10 pb-32 md:pb-8 animate-in fade-in duration-300">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Top Header Bar */}
        <div className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-4 sm:p-5 mb-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-right w-full sm:w-auto">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-[#1E1E1E]">داشبورد سایت‌های من</h1>
              <span className="text-[10px] bg-[#E6F4F0] text-[#0E7A5F] px-2 py-0.5 rounded-full font-bold">
                {toPersianDigits(sites.length)} سایت ثبت‌شده
              </span>
              {currentUser?.phone && (
                <span className="text-[10px] bg-[#FAF7F2] border border-[#E8E2D8] text-[#4A504C] px-2 py-0.5 rounded-full font-mono dir-ltr">
                  {toPersianDigits(currentUser.phone)}
                </span>
              )}
            </div>
            <p className="text-xs text-[#717873]">
              مدیریت و ویرایش وب‌سایت‌های متصل به اینستاگرام
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
            {/* Claim site toggle */}
            <button
              onClick={() => {
                setShowClaimForm(!showClaimForm);
                setClaimFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-[#0E7A5F] bg-[#E6F4F0]/60 hover:bg-[#E6F4F0] transition-colors border border-[#0E7A5F]/20 min-h-[44px]"
              title="ثبت مالکیت پیج اینستاگرام از قبل کراول شده"
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>ثبت مالکیت پیج</span>
            </button>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-[#717873] hover:text-[#BA1A1A] hover:bg-[#FFF2F2] transition-colors border border-[#E8E2D8] min-h-[44px]"
              title="خروج از حساب کاربری"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>

            {/* Single Primary Action: Add new site */}
            <button
              onClick={onNewSite}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] text-[#FAF7F2] text-xs sm:text-sm font-bold shadow-floating hover:shadow-hover transition-all min-h-[44px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ساخت سایت جدید</span>
            </button>
          </div>
        </div>

        {/* Claim Site Form (Expanded) */}
        {showClaimForm && (
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#0E7A5F]/30 p-5 mb-6 shadow-card transition-all">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-[#0E7A5F]" />
                <h2 className="text-sm font-bold text-[#1E1E1E]">ثبت مالکیت سایت یا پیج کراول‌شده</h2>
              </div>
              <button
                onClick={() => setShowClaimForm(false)}
                className="text-xs text-[#717873] hover:text-[#1E1E1E]"
              >
                بستن
              </button>
            </div>

            <p className="text-xs text-[#717873] mb-4 leading-relaxed">
              اگر پیج شما قبلاً کراول شده (مانند <code className="text-[#0E7A5F] font-mono">appwebino@</code>)، آیدی آن را وارد کنید تا به حساب شما متصل گردد.
            </p>

            <form onSubmit={handleClaim} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  dir="ltr"
                  value={claimTarget}
                  onChange={(e) => setClaimTarget(e.target.value)}
                  placeholder="appwebino"
                  className="w-full h-11 px-4 pl-8 rounded-xl border border-[#E8E2D8] text-sm font-mono text-[#1E1E1E] bg-[#FAF7F2] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#0E7A5F]"
                  disabled={claimLoading}
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                  @
                </span>
              </div>

              <button
                type="submit"
                disabled={claimLoading}
                className="h-11 px-6 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] text-[#FAF7F2] text-xs font-bold transition-all shrink-0 flex items-center justify-center gap-1.5"
              >
                {claimLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>در حال ثبت...</span>
                  </>
                ) : (
                  <span>ثبت مالکیت</span>
                )}
              </button>
            </form>

            {claimFeedback && (
              <div className={`mt-3 p-3 rounded-xl text-xs flex items-center gap-2 ${
                claimFeedback.type === 'success'
                  ? 'bg-[#E6F4F0] text-[#0E7A5F] border border-[#0E7A5F]/20'
                  : 'bg-[#FFF2F2] text-[#BA1A1A] border border-[#BA1A1A]/20'
              }`}>
                {claimFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{claimFeedback.message}</span>
              </div>
            )}
          </div>
        )}

        {/* Loading sites state */}
        {sitesLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 text-[#0E7A5F] animate-spin ml-2" />
            <span className="text-xs text-[#717873]">در حال دریافت لیست سایت‌های شما از سرور...</span>
          </div>
        )}

        {/* 2A. HONEST EMPTY STATE */}
        {!sitesLoading && sites.length === 0 && (
          <div className="w-full flex-1 flex flex-col justify-between py-6 sm:py-12 animate-in fade-in duration-300">
            <div className="w-full max-w-xl mx-auto px-4 text-center">
              
              <div className="p-8 sm:p-12 bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] shadow-card">
                <div className="w-16 h-16 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] text-[#717873] flex items-center justify-center mx-auto mb-4 shadow-xs">
                  <Layers className="w-8 h-8 text-[#0E7A5F]" />
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-[#1E1E1E] mb-2">
                  هنوز وب‌سایتی ساخته نشده است
                </h2>
                <p className="text-xs sm:text-sm text-[#4A504C] leading-relaxed mb-8 max-w-md mx-auto">
                  با وارد کردن آیدی پیج اینستاگرام خود، وب‌اپلیکیشن مستقل (PWA) با طراحی ادیتوریال را در کمتر از چند دقیقه بسازید.
                </p>

                {/* Single Clear Primary Action */}
                <button
                  onClick={onNewSite}
                  className="w-full sm:w-auto h-13 min-h-[48px] px-8 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] text-[#FAF7F2] font-bold text-sm sm:text-base shadow-floating hover:shadow-hover transition-all flex items-center justify-center gap-2 mx-auto cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                  <span>ساخت اولین وب‌سایت</span>
                </button>

                {/* Quick Claim suggestion */}
                <div className="mt-8 pt-4 border-t border-[#E8E2D8]/60 flex flex-col items-center justify-center gap-2">
                  <span className="text-[11px] text-[#717873]">
                    قبلاً پیجی مانند appwebino@ ساخته‌اید؟
                  </span>
                  <button
                    onClick={() => {
                      setShowClaimForm(true);
                      setClaimTarget('appwebino');
                    }}
                    className="text-xs text-[#0E7A5F] hover:underline font-bold flex items-center gap-1"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>ثبت مالکیت پیج appwebino@</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* 2B. POPULATED STATE (REAL SITES FROM API) */}
        {!sitesLoading && sites.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {sites.map((site) => {
              const handle = site.business?.handle || 'site';
              const title = site.business?.name || `کسب‌وکار @${handle}`;
              const domain =
                site.publish?.customDomain ||
                (site.publish?.subdomain ? `${site.publish.subdomain}.pwacreat.ir` : `${handle}.pwacreat.ir`);
              const isLive = site.publish?.status === 'live';
              const themeColor = site.design?.tokens?.['--color-primary'] || '#0E7A5F';
              const dateDisplay = formatJalaliDate(site.updatedAt || site.createdAt);
              const isOpening = openingSiteId === (site.projectId || site.id);

              return (
                <div
                  key={site.projectId || site.id}
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E8E2D8] p-5 shadow-card hover:shadow-floating hover:border-[#D5CDBD] transition-all flex flex-col justify-between"
                >
                  <div>
                    {/* Header line of card */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-12 h-12 rounded-xl flex items-center justify-center text-[#FAF7F2] font-black text-xl shadow-xs"
                          style={{ backgroundColor: themeColor }}
                        >
                          {title.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-base font-bold text-[#1E1E1E]">{title}</h2>
                          </div>
                          <span className="text-xs text-[#717873] font-mono dir-ltr block text-right" dir="ltr">
                            @{handle}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isLive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F4F0] text-[#0E7A5F] text-[11px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0E7A5F] animate-pulse"></span>
                            <span>منتشر شده</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E8E2D8] text-[#717873] text-[11px] font-bold">
                            <span>پیش‌نویس</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteSite(site)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#BA1A1A] hover:bg-[#FFF2F2] transition-colors"
                          title="حذف وب‌سایت"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Domain & Date */}
                    <div className="p-3 bg-[#FAF7F2] rounded-xl border border-[#E8E2D8] mb-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#717873] flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5" />
                          <span>دامنه:</span>
                        </span>
                        <span className="font-mono font-bold text-[#0E7A5F] dir-ltr" dir="ltr">
                          {domain}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#717873] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>آخرین به‌روزرسانی:</span>
                        </span>
                        <span className="text-[#1E1E1E] font-medium">
                          {toPersianDigits(dateDisplay)}
                        </span>
                      </div>
                    </div>

                    {(site.business?.tagline || site.business?.description) && (
                      <p className="text-xs text-[#4A504C] leading-relaxed line-clamp-2 mb-4">
                        {site.business.tagline || site.business.description}
                      </p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-3 border-t border-[#E8E2D8]/60">
                    <button
                      type="button"
                      disabled={isOpening}
                      onClick={() => handlePreviewClick(site)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#F3EFEA] border border-[#E8E2D8] text-xs font-semibold text-[#1E1E1E] transition-colors min-h-[44px] cursor-pointer disabled:opacity-60"
                    >
                      {isOpening ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ExternalLink className="w-3.5 h-3.5 text-[#717873]" />
                      )}
                      <span>پیش‌نمایش</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOpening}
                      onClick={() => handleEditClick(site)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0E7A5F] hover:bg-[#0A5E49] text-[#FAF7F2] text-xs font-bold shadow-xs transition-colors min-h-[44px] cursor-pointer disabled:opacity-60"
                    >
                      {isOpening ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Palette className="w-3.5 h-3.5" />
                      )}
                      <span>ویرایش در استودیو</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Footer info note */}
      <footer className="w-full max-w-5xl mx-auto px-4 text-center mt-6">
        <p className="text-[11px] text-[#717873]">
          متصل به API واقعی با احراز هویت پیامکی و ذخیره‌سازی ابری SQLite
        </p>
      </footer>
    </div>
  );
};
