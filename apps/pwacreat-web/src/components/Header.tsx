import React from 'react';
import { Globe, Layers } from 'lucide-react';

interface HeaderProps {
  currentTab?: 'start' | 'sites';
  onNavigate?: (tab: 'start' | 'sites') => void;
}

export const Header: React.FC<HeaderProps> = ({ currentTab = 'start', onNavigate }) => {
  return (
    <header className="w-full bg-[#FAF7F2]/90 backdrop-blur-md border-b border-[#E8E2D8] sticky top-0 z-40 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-18 sm:h-20 flex items-center justify-between">
        
        {/* Brand / Logo - Editorial Minimalist */}
        <div 
          onClick={() => onNavigate?.('start')}
          className="flex items-center gap-3 cursor-pointer select-none group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#0E7A5F] flex items-center justify-center text-[#FAF7F2] shadow-sm transition-transform duration-200 group-hover:scale-105">
            <span className="font-bold text-xl leading-none">P</span>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-lg text-[#1E1E1E] tracking-tight">pwacreat</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#0E7A5F]"></span>
              <span className="text-xs font-medium text-[#717873] hidden sm:inline">وب</span>
            </div>
            <span className="block text-[11px] text-[#717873]">تبدیل اینستاگرام به وب‌سایت ادیتوریال</span>
          </div>
        </div>

        {/* Desktop Navigation Links */}
        <div className="hidden md:flex items-center gap-2">
          <button
            onClick={() => onNavigate?.('start')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 min-h-[44px] flex items-center gap-2 ${
              currentTab === 'start'
                ? 'bg-[#E6F4F0] text-[#0E7A5F]'
                : 'text-[#4A504C] hover:text-[#1E1E1E] hover:bg-[#F3EFEA]'
            }`}
          >
            <Globe className="w-4 h-4 text-current" />
            <span>ساخت سایت جدید</span>
          </button>

          <button
            onClick={() => onNavigate?.('sites')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 min-h-[44px] flex items-center gap-2 ${
              currentTab === 'sites'
                ? 'bg-[#E6F4F0] text-[#0E7A5F]'
                : 'text-[#4A504C] hover:text-[#1E1E1E] hover:bg-[#F3EFEA]'
            }`}
          >
            <Layers className="w-4 h-4 text-current" />
            <span>سایت‌های من</span>
          </button>
        </div>

        {/* Status / Mode Indicator */}
        <div className="hidden sm:flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFFFF] border border-[#E8E2D8] text-xs font-medium text-[#4A504C] shadow-xs">
            <span className="w-2 h-2 rounded-full bg-[#0E7A5F] animate-pulse"></span>
            <span>طراحی ادیتوریال PWA</span>
          </div>
        </div>

      </div>
    </header>
  );
};
