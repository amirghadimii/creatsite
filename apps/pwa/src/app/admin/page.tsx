'use client';

import React, { useEffect, useState, useCallback } from 'react';
import type {
  AdminOverviewStats,
  AdminUserItem,
  AdminSiteItem,
  AdminOrderItem,
} from '@instasite/shared';

function toPersianDigits(input: number | string | null | undefined): string {
  if (input === null || input === undefined) return '';
  const str = typeof input === 'number' ? input.toLocaleString('en-US') : String(input);
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return str.replace(/\d/g, (d) => persianDigits[Number(d)]).replace(/,/g, '٬');
}

type AdminTab = 'users' | 'sites' | 'orders';

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('sites');
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState(true);

  // Users state
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersTotalPages, setUsersTotalPages] = useState(1);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);

  // Sites state
  const [sites, setSites] = useState<AdminSiteItem[]>([]);
  const [sitesPage, setSitesPage] = useState(1);
  const [sitesTotalPages, setSitesTotalPages] = useState(1);
  const [sitesStatusFilter, setSitesStatusFilter] = useState<'all' | 'draft' | 'live'>('all');
  const [sitesHandleQuery, setSitesHandleQuery] = useState('');
  const [isLoadingSites, setIsLoadingSites] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<AdminOrderItem[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotalPages, setOrdersTotalPages] = useState(1);
  const [ordersStatusFilter, setOrdersStatusFilter] = useState<string>('all');
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);

  // Action states & Modals
  const [confirmModal, setConfirmModal] = useState<{
    type: 'unpublish' | 'mark-paid';
    id: string;
    title: string;
    description: string;
  } | null>(null);
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch Overview stats
  const fetchOverview = useCallback(async () => {
    setIsLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview');
      if (res.ok) {
        const data = await res.json();
        setOverview(data);
      } else {
        const err = await res.json().catch(() => ({}));
        setFeedback({ type: 'error', message: err.error || 'خطا در بارگذاری آمار کلی.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'خطا در ارتباط با سرور برای دریافت آمار.' });
    } finally {
      setIsLoadingOverview(false);
    }
  }, []);

  // Fetch Users
  const fetchUsers = useCallback(async (page: number = 1) => {
    setIsLoadingUsers(true);
    try {
      const res = await fetch(`/api/admin/users?page=${page}&pageSize=15`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setUsersPage(data.pagination?.page || 1);
        setUsersTotalPages(data.pagination?.totalPages || 1);
      }
    } catch {
      // silently ignore or set feedback
    } finally {
      setIsLoadingUsers(false);
    }
  }, []);

  // Fetch Sites
  const fetchSites = useCallback(async (page: number = 1, status: string = 'all', handle: string = '') => {
    setIsLoadingSites(true);
    try {
      let url = `/api/admin/sites?page=${page}&pageSize=15`;
      if (status !== 'all') url += `&status=${status}`;
      if (handle.trim()) url += `&handle=${encodeURIComponent(handle.trim())}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setSites(data.sites || []);
        setSitesPage(data.pagination?.page || 1);
        setSitesTotalPages(data.pagination?.totalPages || 1);
      }
    } catch {
      // silently ignore
    } finally {
      setIsLoadingSites(false);
    }
  }, []);

  // Fetch Orders
  const fetchOrders = useCallback(async (page: number = 1, status: string = 'all') => {
    setIsLoadingOrders(true);
    try {
      let url = `/api/admin/orders?page=${page}&pageSize=15`;
      if (status !== 'all') url += `&status=${status}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        setOrdersPage(data.pagination?.page || 1);
        setOrdersTotalPages(data.pagination?.totalPages || 1);
      }
    } catch {
      // silently ignore
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Tab switch effect
  useEffect(() => {
    if (activeTab === 'users') fetchUsers(usersPage);
    else if (activeTab === 'sites') fetchSites(sitesPage, sitesStatusFilter, sitesHandleQuery);
    else if (activeTab === 'orders') fetchOrders(ordersPage, ordersStatusFilter);
  }, [activeTab, usersPage, sitesPage, sitesStatusFilter, sitesHandleQuery, ordersPage, ordersStatusFilter, fetchUsers, fetchSites, fetchOrders]);

  // Execute confirmed action
  const handleExecuteAction = async () => {
    if (!confirmModal) return;
    setIsActionSubmitting(true);
    setFeedback(null);

    try {
      if (confirmModal.type === 'unpublish') {
        const res = await fetch(`/api/admin/sites/${confirmModal.id}/unpublish`, {
          method: 'POST',
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setFeedback({ type: 'success', message: `سایت با موفقیت از حالت انتشار خارج شد.` });
          fetchSites(sitesPage, sitesStatusFilter, sitesHandleQuery);
          fetchOverview();
        } else {
          setFeedback({ type: 'error', message: data.error || 'خطا در لغو انتشار سایت.' });
        }
      } else if (confirmModal.type === 'mark-paid') {
        const res = await fetch(`/api/admin/orders/${confirmModal.id}/mark-paid`, {
          method: 'POST',
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setFeedback({
            type: 'success',
            message: data.message || 'پرداخت با موفقیت تأیید شد و اشتراک فعال گردید.',
          });
          fetchOrders(ordersPage, ordersStatusFilter);
          fetchOverview();
        } else {
          setFeedback({ type: 'error', message: data.error || 'خطا در ثبت پرداخت سفارش.' });
        }
      }
    } catch {
      setFeedback({ type: 'error', message: 'خطا در برقراری ارتباط با سرور.' });
    } finally {
      setIsActionSubmitting(false);
      setConfirmModal(null);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 flex flex-col gap-6 text-right font-sans">
      {/* Top Header */}
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-[#0E7A5F] shadow-sm shadow-[#0E7A5F]/50" />
            <h1 className="text-xl sm:text-2xl font-black text-white">پنل مدیریت اینستاسایت (AppWebino)</h1>
          </div>
          <p className="text-xs text-slate-400 mt-1 mr-6">
            مرکز کنترل و پایش کاربران، سایت‌ها، سفارش‌ها و اشتراک‌ها (ROADMAP 7.1)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              fetchOverview();
              if (activeTab === 'users') fetchUsers(usersPage);
              if (activeTab === 'sites') fetchSites(sitesPage, sitesStatusFilter, sitesHandleQuery);
              if (activeTab === 'orders') fetchOrders(ordersPage, ordersStatusFilter);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-medium transition-colors flex items-center gap-2"
          >
            <span>🔄</span>
            <span>بروزرسانی داده‌ها</span>
          </button>
          <a
            href="/"
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
          >
            صفحه اصلی
          </a>
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/60 border-rose-800 text-rose-300'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white text-sm leading-none"
          >
            ✕
          </button>
        </div>
      )}

      {/* Overview Metric Cards */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        {/* Card 1: Users */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">کاربران ثبت‌نامی</span>
          <div className="text-2xl font-black text-white my-2">
            {isLoadingOverview ? '...' : toPersianDigits(overview?.users?.total ?? 0)}
          </div>
          <span className="text-[10px] text-slate-500">احراز هویت با پیامک (OTP)</span>
        </div>

        {/* Card 2: Sites */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">سایت‌های ایجاد شده</span>
          <div className="text-2xl font-black text-white my-2">
            {isLoadingOverview ? '...' : toPersianDigits(overview?.sites?.total ?? 0)}
          </div>
          <div className="flex items-center gap-2 text-[10px]">
            <span className="text-emerald-400 font-medium">
              زنده: {toPersianDigits(overview?.sites?.live ?? 0)}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">
              پیش‌نویس: {toPersianDigits(overview?.sites?.draft ?? 0)}
            </span>
          </div>
        </div>

        {/* Card 3: Orders */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">کل سفارش‌ها</span>
          <div className="text-2xl font-black text-white my-2">
            {isLoadingOverview ? '...' : toPersianDigits(overview?.orders?.total ?? 0)}
          </div>
          <div className="flex items-center gap-2 text-[10px]">
            <span className="text-emerald-400 font-medium">
              پرداخت: {toPersianDigits(overview?.orders?.paid ?? 0)}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-amber-400">
              انتظار: {toPersianDigits(overview?.orders?.pending_payment ?? 0)}
            </span>
          </div>
        </div>

        {/* Card 4: Entitlements */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-400">اشتراک‌های فعال</span>
          <div className="text-2xl font-black text-white my-2">
            {isLoadingOverview ? '...' : toPersianDigits(overview?.activeEntitlements?.total ?? 0)}
          </div>
          <span className="text-[10px] text-emerald-400 font-medium">پلن‌های تجاری تاییدشده</span>
        </div>

        {/* Card 5: Revenue */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-[#0E7A5F]/30 bg-gradient-to-b from-slate-900 to-[#0E7A5F]/10 flex flex-col justify-between col-span-2 md:col-span-1">
          <span className="text-[11px] font-bold text-[#0E7A5F]">مجموع درآمد (تومان)</span>
          <div className="text-2xl font-black text-emerald-300 my-2">
            {isLoadingOverview ? '...' : toPersianDigits(overview?.revenue?.totalToman ?? 0)}
          </div>
          <span className="text-[10px] text-slate-400">سفارش‌های با پرداخت موفق</span>
        </div>
      </section>

      {/* Main Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-800 pt-2">
        <button
          onClick={() => setActiveTab('sites')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'sites'
              ? 'border-[#0E7A5F] text-[#0E7A5F]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          مدیریت سایت‌ها ({toPersianDigits(overview?.sites?.total ?? 0)})
        </button>

        <button
          onClick={() => setActiveTab('orders')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'orders'
              ? 'border-[#0E7A5F] text-[#0E7A5F]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          سفارش‌ها و صورت‌حساب‌ها ({toPersianDigits(overview?.orders?.total ?? 0)})
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
            activeTab === 'users'
              ? 'border-[#0E7A5F] text-[#0E7A5F]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          کاربران سیستم ({toPersianDigits(overview?.users?.total ?? 0)})
        </button>
      </div>

      {/* Tab 1: SITES TABLE */}
      {activeTab === 'sites' && (
        <div className="flex flex-col gap-4">
          {/* Sites Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-bold ml-1">وضعیت:</span>
              {(['all', 'live', 'draft'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setSitesStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    sitesStatusFilter === st
                      ? 'bg-[#0E7A5F] text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st === 'all' ? 'همه' : st === 'live' ? 'زنده' : 'پیش‌نویس'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="جستجوی هندل یا ساب‌دامین..."
                value={sitesHandleQuery}
                onChange={(e) => setSitesHandleQuery(e.target.value)}
                className="w-full sm:w-64 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs outline-none focus:border-[#0E7A5F]"
              />
              {sitesHandleQuery && (
                <button
                  onClick={() => setSitesHandleQuery('')}
                  className="px-2 py-1 text-slate-400 hover:text-white text-xs"
                >
                  پاک‌کردن
                </button>
              )}
            </div>
          </div>

          {/* Sites Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/40">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="p-3.5 font-bold">هندل اینستاگرام</th>
                  <th className="p-3.5 font-bold">آدرس وب‌سایت</th>
                  <th className="p-3.5 font-bold">وضعیت انتشار</th>
                  <th className="p-3.5 font-bold">مالک (شماره موبایل)</th>
                  <th className="p-3.5 font-bold">سطح (Tier)</th>
                  <th className="p-3.5 font-bold">تاریخ تغییر</th>
                  <th className="p-3.5 font-bold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {isLoadingSites ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      در حال بارگذاری اطلاعات سایت‌ها...
                    </td>
                  </tr>
                ) : sites.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      هیچ سایتی مطابق با فیلترهای انتخابی یافت نشد.
                    </td>
                  </tr>
                ) : (
                  sites.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="p-3.5 font-bold text-white">
                        <span>@{s.handle}</span>
                      </td>
                      <td className="p-3.5 text-slate-300 font-mono text-[11px]" dir="ltr">
                        {s.customDomain || (s.subdomain ? `${s.subdomain}.pwacreat.ir` : '—')}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            s.status === 'live'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-slate-700/30 text-slate-400 border border-slate-700/40'
                          }`}
                        >
                          {s.status === 'live' ? '● منتشرشده (زنده)' : 'پیش‌نویس'}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-300 font-mono text-[11px]" dir="ltr">
                        {s.ownerPhone ? toPersianDigits(s.ownerPhone) : 'بدون مالک'}
                      </td>
                      <td className="p-3.5 text-slate-400 uppercase text-[10px]">{s.tier}</td>
                      <td className="p-3.5 text-slate-400 text-[11px]">
                        {new Date(s.updatedAt).toLocaleDateString('fa-IR')}
                      </td>
                      <td className="p-3.5 text-center">
                        {s.status === 'live' ? (
                          <button
                            onClick={() =>
                              setConfirmModal({
                                type: 'unpublish',
                                id: s.id,
                                title: `لغو انتشار سایت @${s.handle}`,
                                description: `آیا از خارج کردن سایت @${s.handle} از حالت زنده و بازگردانی آن به پیش‌نویس اطمینان دارید؟ موتور رندر بلافاصله سرویس‌دهی عمومی را متوقف خواهد کرد.`,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold text-[11px] transition-colors"
                          >
                            لغو انتشار
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Sites Pagination */}
          {sitesTotalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
              <span>
                صفحه {toPersianDigits(sitesPage)} از {toPersianDigits(sitesTotalPages)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={sitesPage <= 1}
                  onClick={() => setSitesPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:border-slate-700"
                >
                  صفحه قبلی
                </button>
                <button
                  disabled={sitesPage >= sitesTotalPages}
                  onClick={() => setSitesPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:border-slate-700"
                >
                  صفحه بعدی
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: ORDERS TABLE */}
      {activeTab === 'orders' && (
        <div className="flex flex-col gap-4">
          {/* Orders Filter Bar */}
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-900/60 border border-slate-800 overflow-x-auto">
            <span className="text-xs text-slate-400 font-bold ml-1">وضعیت سفارش:</span>
            {[
              { id: 'all', label: 'همه' },
              { id: 'pending_payment', label: 'در انتظار پرداخت' },
              { id: 'paid', label: 'پرداخت شده' },
              { id: 'failed', label: 'ناموفق' },
              { id: 'expired', label: 'منقضی' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setOrdersStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                  ordersStatusFilter === st.id
                    ? 'bg-[#0E7A5F] text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Orders Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/40">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="p-3.5 font-bold">شناسه سفارش</th>
                  <th className="p-3.5 font-bold">کاربر (موبایل)</th>
                  <th className="p-3.5 font-bold">سایت</th>
                  <th className="p-3.5 font-bold">پلن انتخابی</th>
                  <th className="p-3.5 font-bold">مبلغ (تومان)</th>
                  <th className="p-3.5 font-bold">وضعیت</th>
                  <th className="p-3.5 font-bold">درگاه / کد پیگیری</th>
                  <th className="p-3.5 font-bold">تاریخ ثبت</th>
                  <th className="p-3.5 font-bold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {isLoadingOrders ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500">
                      در حال بارگذاری لیست سفارش‌ها...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500">
                      سفارشی با این وضعیت ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="p-3.5 font-mono text-[11px] text-slate-400" dir="ltr">
                        {o.id.substring(0, 14)}...
                      </td>
                      <td className="p-3.5 font-mono text-slate-300" dir="ltr">
                        {o.userPhone ? toPersianDigits(o.userPhone) : o.userId.substring(0, 8)}
                      </td>
                      <td className="p-3.5 font-bold text-white">
                        {o.projectHandle ? `@${o.projectHandle}` : o.projectId.substring(0, 8)}
                      </td>
                      <td className="p-3.5 text-slate-300 font-medium">{o.planId}</td>
                      <td className="p-3.5 font-bold text-emerald-400">
                        {toPersianDigits(o.amountToman)}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            o.status === 'paid'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : o.status === 'pending_payment'
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {o.status === 'paid'
                            ? 'پرداخت شده'
                            : o.status === 'pending_payment'
                            ? 'در انتظار پرداخت'
                            : o.status === 'failed'
                            ? 'ناموفق'
                            : 'منقضی'}
                        </span>
                      </td>
                      <td className="p-3.5 text-[11px] text-slate-400 font-mono" dir="ltr">
                        {o.gatewayRefId || o.gateway || '—'}
                      </td>
                      <td className="p-3.5 text-slate-400 text-[11px]">
                        {new Date(o.createdAt).toLocaleDateString('fa-IR')}
                      </td>
                      <td className="p-3.5 text-center">
                        {o.status === 'pending_payment' ? (
                          <button
                            onClick={() =>
                              setConfirmModal({
                                type: 'mark-paid',
                                id: o.id,
                                title: `تأیید پرداخت دستی سفارش`,
                                description: `آیا واریز مبلغ ${toPersianDigits(
                                  o.amountToman
                                )} تومان (کارت‌به‌کارت یا آفلاین) برای سفارش ${
                                  o.id
                                } تایید شود؟ این عملیات اشتراک پلن را از طریق مسیر استاندارد ایجاد و ثبت می‌نماید.`,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#0E7A5F]/20 hover:bg-[#0E7A5F]/30 text-emerald-300 border border-[#0E7A5F]/40 font-bold text-[11px] transition-colors"
                          >
                            تأیید پرداخت دستی
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500">تکمیل‌شده</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Orders Pagination */}
          {ordersTotalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
              <span>
                صفحه {toPersianDigits(ordersPage)} از {toPersianDigits(ordersTotalPages)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={ordersPage <= 1}
                  onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:border-slate-700"
                >
                  صفحه قبلی
                </button>
                <button
                  disabled={ordersPage >= ordersTotalPages}
                  onClick={() => setOrdersPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:border-slate-700"
                >
                  صفحه بعدی
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: USERS TABLE */}
      {activeTab === 'users' && (
        <div className="flex flex-col gap-4">
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/40">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="p-3.5 font-bold">شناسه کاربر</th>
                  <th className="p-3.5 font-bold">شماره موبایل (ایران)</th>
                  <th className="p-3.5 font-bold">تعداد سایت‌های متصل</th>
                  <th className="p-3.5 font-bold">تاریخ عضویت</th>
                  <th className="p-3.5 font-bold">آخرین فعالیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {isLoadingUsers ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      در حال بارگذاری لیست کاربران...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      کاربری در سیستم ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="p-3.5 font-mono text-slate-400 text-[11px]" dir="ltr">
                        {u.id}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-white" dir="ltr">
                        {toPersianDigits(u.phone)}
                      </td>
                      <td className="p-3.5 font-bold text-[#0E7A5F]">
                        {toPersianDigits(u.siteCount)} سایت
                      </td>
                      <td className="p-3.5 text-slate-400 text-[11px]">
                        {new Date(u.createdAt).toLocaleDateString('fa-IR')}
                      </td>
                      <td className="p-3.5 text-slate-500 text-[11px]">
                        {new Date(u.updatedAt).toLocaleDateString('fa-IR')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Users Pagination */}
          {usersTotalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
              <span>
                صفحه {toPersianDigits(usersPage)} از {toPersianDigits(usersTotalPages)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={usersPage <= 1}
                  onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:border-slate-700"
                >
                  صفحه قبلی
                </button>
                <button
                  disabled={usersPage >= usersTotalPages}
                  onClick={() => setUsersPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:border-slate-700"
                >
                  صفحه بعدی
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Step Dialog / Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 text-right shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg ${
                  confirmModal.type === 'unpublish'
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-emerald-500/20 text-emerald-400'
                }`}
              >
                {confirmModal.type === 'unpublish' ? '⚠️' : '💳'}
              </span>
              <h3 className="text-base font-bold text-white">{confirmModal.title}</h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{confirmModal.description}</p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                disabled={isActionSubmitting}
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
              >
                انصراف
              </button>
              <button
                disabled={isActionSubmitting}
                onClick={handleExecuteAction}
                className={`px-5 py-2 rounded-xl text-white text-xs font-bold transition-colors flex items-center gap-2 ${
                  confirmModal.type === 'unpublish'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-[#0E7A5F] hover:bg-[#0c6b53]'
                }`}
              >
                {isActionSubmitting && (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                )}
                <span>تأیید و اعمال</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
