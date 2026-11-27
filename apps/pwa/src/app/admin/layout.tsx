import React from 'react';
import { cookies, headers } from 'next/headers';
import { unauthorized, forbidden } from 'next/navigation';
import { store } from '../../lib/store';
import { isUserAdmin } from '../../lib/admin-auth';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const reqHeaders = await headers();

  let token: string | null = null;
  const authHeader = reqHeaders.get('authorization') || reqHeaders.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  }

  if (!token) {
    const cookieToken = cookieStore.get('session_token')?.value;
    if (cookieToken) {
      token = decodeURIComponent(cookieToken).trim();
    }
  }

  if (!token) {
    unauthorized();
  }

  const authContext = store.validateSession(token);
  if (!authContext) {
    unauthorized();
  }

  if (!isUserAdmin(authContext.user.phone)) {
    forbidden();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans" dir="rtl">
      {children}
    </div>
  );
}
