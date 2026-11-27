import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { StartScreen } from './components/StartScreen';
import { BuildingScreen } from './components/BuildingScreen';
import { LivePreviewScreen } from './components/LivePreviewScreen';
import { StudioScreen } from './components/StudioScreen';
import { PublishScreen } from './components/PublishScreen';
import { PublishSuccessScreen } from './components/PublishSuccessScreen';
import { MySitesScreen } from './components/MySitesScreen';
import { initializeDatabase, db } from './lib/db';
import { api } from './lib/api';
import { CANONICAL_SAMPLE_DATA, type SiteData } from './lib/canonicalData';

type AppStep = 'start' | 'building' | 'preview' | 'studio' | 'publish' | 'success' | 'sites';

export const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<AppStep>('start');
  const [siteData, setSiteData] = useState<SiteData>(CANONICAL_SAMPLE_DATA);

  useEffect(() => {
    // مقداردهی اولیه پایگاه داده آفلاین در استارتاپ
    initializeDatabase().catch((err) => {
      console.warn('DB initialization error:', err);
    });
  }, []);

  const handleStartBuilding = (handle: string) => {
    setSiteData((prev) => ({
      ...prev,
      id: `site-${handle}`,
      handle,
      title: handle === 'cafe_nemooneh' ? 'کافه نمونه' : `کسب‌وکار @${handle}`,
      domain: `${handle.replace(/_/g, '-')}.pwacreat.ir`,
      createdAt: new Date().toISOString(),
    }));
    setCurrentStep('building');
  };

  const handleBuildingComplete = () => {
    setCurrentStep('preview');
  };

  const handleBuildingCancel = () => {
    setCurrentStep('start');
  };

  const handleGoToStudio = () => {
    setCurrentStep('studio');
  };

  const handleGoToPublish = (updatedData: SiteData) => {
    setSiteData(updatedData);
    db.sites.put(updatedData).catch(console.warn);
    setCurrentStep('publish');
  };

  const handleConfirmPublish = async () => {
    // در صورت ورود کاربر، ثبت مالکیت سایت در API واقعی سرور
    try {
      if (api.getToken()) {
        await api.claimSite(siteData.handle).catch(() => {});
      }
    } catch {
      // ادامه به عنوان حالت آفلاین
    }
    // ذخیره در IndexedDB به عنوان کش آفلاین
    await db.sites.put(siteData);
    setCurrentStep('success');
  };

  const handleNavigate = (tab: 'start' | 'sites') => {
    if (tab === 'start') {
      setCurrentStep('start');
    } else {
      setCurrentStep('sites');
    }
  };

  const handlePreviewFromDashboard = (selected: SiteData) => {
    setSiteData(selected);
    setCurrentStep('preview');
  };

  const handleEditFromDashboard = (selected: SiteData) => {
    setSiteData(selected);
    setCurrentStep('studio');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#1E1E1E] antialiased selection:bg-[#0E7A5F]/20 selection:text-[#0E7A5F]">
      <Header 
        currentTab={currentStep === 'sites' ? 'sites' : 'start'} 
        onNavigate={handleNavigate} 
      />

      <main className="flex-1 flex flex-col">
        {currentStep === 'start' && (
          <StartScreen onStartBuilding={handleStartBuilding} />
        )}

        {currentStep === 'building' && (
          <BuildingScreen 
            handle={siteData.handle} 
            onComplete={handleBuildingComplete}
            onCancel={handleBuildingCancel}
          />
        )}

        {currentStep === 'preview' && (
          <LivePreviewScreen 
            siteData={siteData}
            onGoToStudio={handleGoToStudio}
            onBack={() => setCurrentStep('start')}
          />
        )}

        {currentStep === 'studio' && (
          <StudioScreen 
            siteData={siteData}
            onGoToPublish={handleGoToPublish}
            onBack={() => setCurrentStep('preview')}
          />
        )}

        {currentStep === 'publish' && (
          <PublishScreen 
            siteData={siteData}
            onConfirmPublish={handleConfirmPublish}
            onBack={() => setCurrentStep('studio')}
          />
        )}

        {currentStep === 'success' && (
          <PublishSuccessScreen 
            siteData={siteData}
            onGoToDashboard={() => setCurrentStep('sites')}
            onViewLiveSite={() => setCurrentStep('preview')}
          />
        )}

        {currentStep === 'sites' && (
          <MySitesScreen 
            onNewSite={() => setCurrentStep('start')}
            onPreviewSite={handlePreviewFromDashboard}
            onEditSite={handleEditFromDashboard}
          />
        )}
      </main>

      <MobileNav 
        currentTab={currentStep === 'sites' ? 'sites' : 'start'} 
        onNavigate={handleNavigate} 
      />
    </div>
  );
};

export default App;
