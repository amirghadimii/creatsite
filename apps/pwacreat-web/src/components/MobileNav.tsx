import React from 'react';
import { Sparkles, Layers } from 'lucide-react';

interface MobileNavProps {
  currentTab: 'start' | 'sites';
  onNavigate: (tab: 'start' | 'sites') => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ currentTab, onNavigate }) => {
  return (
    <nav 
      aria-label="ناوبری موبایل"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#E8E2D8] px-4 py-2 flex items-center justify-around shadow-lg"
    >
      <button
        onClick={() => onNavigate('start')}
        className={`flex-1 flex flex-col items-center justify-center py-1.5 px-3 rounded-xl min-h-[48px] transition-colors ${
          currentTab === 'start'
            ? 'text-[#0E7A5F] bg-[#E6F4F0]/60 font-medium'
            : 'text-[#717873] hover:text-[#1E1E1E]'
        }`}
      >
        <Sparkles className="w-5 h-5 mb-1" />
        <span className="text-xs">ساخت سایت</span>
      </button>

      <button
        onClick={() => onNavigate('sites')}
        className={`flex-1 flex flex-col items-center justify-center py-1.5 px-3 rounded-xl min-h-[48px] transition-colors ${
          currentTab === 'sites'
            ? 'text-[#0E7A5F] bg-[#E6F4F0]/60 font-medium'
            : 'text-[#717873] hover:text-[#1E1E1E]'
        }`}
      >
        <Layers className="w-5 h-5 mb-1" />
        <span className="text-xs">سایت‌های من</span>
      </button>
    </nav>
  );
};
