import React from 'react';

export interface AppwebinoFooterBadgeProps {
  showBadge: boolean;
}

export const AppwebinoFooterBadge: React.FC<AppwebinoFooterBadgeProps> = ({ showBadge }) => {
  if (!showBadge) return null;

  return (
    <div className="w-full border-t border-black/5 dark:border-white/10 py-6 px-4 text-center">
      <a
        href="https://appwebino.ir"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full text-xs font-medium transition-all duration-200 hover:scale-105 shadow-sm"
        style={{
          backgroundColor: 'var(--color-surface, #ffffff)',
          color: 'var(--color-text, #1e293b)',
          border: '1px solid rgba(0,0,0,0.08)',
        }}
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span>قدرت گرفته از پلتفرم اینستاسایت</span>
        <span className="font-bold opacity-80">اپوبینو (AppWebino)</span>
      </a>
    </div>
  );
};
