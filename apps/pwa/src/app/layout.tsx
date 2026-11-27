import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'اینستاسایت | پیج اینستاتو بده، سایتتو تحویل بگیر',
  description: 'تبدیل پیج اینستاگرام به وب‌سایت با هوش مصنوعی اپوبینو در چند ثانیه',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <meta name="theme-color" content="#0f172a" />
      </head>
      <body className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
