'use client';

import React, { useEffect, useState } from 'react';
import { LeadDbRecord } from '@instasite/shared';

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<LeadDbRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'hot' | 'warm'>('all');
  const [authKey, setAuthKey] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchLeads = async () => {
    setIsLoading(true);
    const url = filter === 'all' ? '/api/leads' : `/api/leads?temperature=${filter}`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      setLeads(data.leads || []);
    } catch {
      alert('خطا در دریافت لیست لیدها');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchLeads();
    }
  }, [isAuthenticated, filter]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (authKey === 'appwebino2026' || authKey === 'admin') {
      setIsAuthenticated(true);
    } else {
      alert('رمز عبور پنل مدیریت نادرست است.');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm p-6 rounded-3xl bg-slate-900 border border-slate-800 text-right shadow-2xl space-y-4"
        >
          <div className="flex items-center gap-3 mb-2">
            <span className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold">
              ★
            </span>
            <h2 className="text-base font-black text-white">ورود به پنل مدیریت لیدهای اپوبینو</h2>
          </div>
          <p className="text-xs text-slate-400">
            برای مشاهده اطلاعات تماس مالکین پیج‌ها، رمز مدیریت را وارد کنید.
          </p>
          <input
            type="password"
            placeholder="رمز عبور مدیریت"
            value={authKey}
            onChange={(e) => setAuthKey(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs outline-none focus:border-purple-500"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
          >
            ورود به داشبورد
          </button>
        </form>
      </div>
    );
  }

  const hotCount = leads.filter((l) => l.temperature === 'hot').length;
  const warmCount = leads.filter((l) => l.temperature === 'warm').length;

  return (
    <div className="flex-1 p-4 sm:p-8 max-w-7xl mx-auto w-full text-right">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white">
            داشبورد مدیریت لیدها (اینستاسایت - اپوبینو)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            مشتریان مستعد ارتقا به دامنه اختصاصی، ایندکس گوگل و دیزاین HIGH
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filter === 'all' ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            همه ({leads.length})
          </button>
          <button
            onClick={() => setFilter('hot')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filter === 'hot' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            🔥 داغ / Hot ({hotCount})
          </button>
          <button
            onClick={() => setFilter('warm')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filter === 'warm' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            گرم / Warm ({warmCount})
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-slate-400 text-xs">در حال واکشی لیدها...</div>
      ) : leads.length === 0 ? (
        <div className="text-center py-16 rounded-3xl bg-slate-900 border border-slate-800 text-slate-400 text-xs">
          هنوز لیدی ثبت نشده است.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-slate-900/60 shadow-xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-800/80 text-slate-400 font-bold border-b border-slate-800">
              <tr>
                <th className="p-4">پیج اینستاگرام</th>
                <th className="p-4">شماره موبایل مالک</th>
                <th className="p-4">درخواست</th>
                <th className="p-4">دامنه پیشنهادی</th>
                <th className="p-4">وضعیت</th>
                <th className="p-4">تاریخ ثبت</th>
                <th className="p-4 text-center">لینک سایت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="p-4 font-bold text-white" dir="ltr">
                    @{lead.handle}
                  </td>
                  <td className="p-4 font-mono font-bold text-emerald-400" dir="ltr">
                    <a href={`tel:${lead.ownerPhone}`} className="hover:underline">
                      {lead.ownerPhone}
                    </a>
                  </td>
                  <td className="p-4 text-slate-300">
                    {lead.requestedAction === 'custom_domain' && 'دامنه اختصاصی'}
                    {lead.requestedAction === 'high_tier_design' && 'طراحی اختصاصی HIGH'}
                    {lead.requestedAction === 'seo_indexing' && 'سئو و گوگل'}
                    {lead.requestedAction === 'badge_removal' && 'حذف نشان فوتر'}
                    {lead.requestedAction === 'subdomain_publish' && 'سابدامین رایگان'}
                    {lead.requestedAction === 'quota_exceeded' && 'اتمام سهمیه چت'}
                  </td>
                  <td className="p-4 font-mono text-amber-300" dir="ltr">
                    {lead.desiredDomain || '-'}
                  </td>
                  <td className="p-4">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        lead.temperature === 'hot'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      }`}
                    >
                      {lead.temperature === 'hot' ? '🔥 داغ (درخواست ارتقا)' : 'گرم (انتشار رایگان)'}
                    </span>
                  </td>
                  <td className="p-4 text-slate-400 text-[11px]" dir="ltr">
                    {new Date(lead.createdAt).toLocaleString('fa-IR')}
                  </td>
                  <td className="p-4 text-center">
                    <a
                      href={`/studio/${lead.projectId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold"
                    >
                      مشاهده سایت
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
