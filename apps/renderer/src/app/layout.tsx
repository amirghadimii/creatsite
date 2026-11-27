import React from 'react';

export default function SubdomainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl">
      <body className="w-full min-h-screen antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
