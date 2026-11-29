import React, { useState, useEffect, useRef } from 'react';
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
import { api, ApiError, applySiteEdits, projectToSiteData } from './lib/api';
import { CANONICAL_SAMPLE_DATA, type SiteData } from './lib/canonicalData';

type AppStep = 'start' | 'building' | 'preview' | 'studio' | 'publish' | 'success' | 'sites';

export const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<AppStep>('start');
  const [siteData, setSiteData] = useState<SiteData>(CANONICAL_SAMPLE_DATA);
  const [handle, setHandle] = useState('');
  const [buildError, setBuildError] = useState('');
  const [publishError, setPublishError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [returnToPublish, setReturnToPublish] = useState(false);
  const crawlRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    // مقداردهی اولیه پایگاه داده آفلاین در استارتاپ
    initializeDatabase().catch((err) => {
      console.warn('DB initialization error:', err);
    });
    return () => crawlRequest.current?.abort();
  }, []);

  const handleStartBuilding = async (requestedHandle: string) => {
    crawlRequest.current?.abort();
    const controller = new AbortController();
    crawlRequest.current = controller;
    setHandle(requestedHandle);
    setBuildError('');
    setCurrentStep('building');
    try {
      const project = await api.crawlSite(requestedHandle, controller.signal);
      if (controller.signal.aborted) return;
      setSiteData(projectToSiteData(project));
      setCurrentStep('preview');
    } catch (err) {
      if (!controller.signal.aborted) {
        setBuildError(err instanceof Error ? err.message : 'ساخت سایت با خطا مواجه شد.');
      }
    } finally {
      if (crawlRequest.current === controller) crawlRequest.current = null;
    }
  };

  const handleBuildingCancel = () => {
    crawlRequest.current?.abort();
    setCurrentStep('start');
  };

  const handleGoToStudio = () => {
    setCurrentStep('studio');
  };

  const handleGoToPublish = (updatedData: SiteData) => {
    setSiteData(updatedData);
    setPublishError('');
    setCurrentStep('publish');
  };

  const handleConfirmPublish = async () => {
    if (publishing) return;
    if (!api.getToken()) {
      setReturnToPublish(true);
      setCurrentStep('sites');
      return;
    }
    setPublishing(true);
    setPublishError('');
    try {
      const { site } = await api.claimSite(siteData.id);
      await api.updateSite(siteData.id, applySiteEdits(site, siteData));
      const published = await api.publishSite(siteData.id);
      const updated = projectToSiteData(published.site);
      setSiteData({ ...updated, publicUrl: published.publicUrl });
      db.sites.put({ ...updated, publicUrl: published.publicUrl }).catch(console.warn);
      setCurrentStep('success');
    } catch (err) {
      if (err instanceof ApiError && err.isUnauthorized()) {
        api.clearToken();
        setReturnToPublish(true);
        setCurrentStep('sites');
      } else {
        setPublishError(err instanceof Error ? err.message : 'انتشار سایت با خطا مواجه شد.');
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleNavigate = (tab: 'start' | 'sites') => {
    if (publishing) return;
    crawlRequest.current?.abort();
    setReturnToPublish(false);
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
            handle={handle}
            error={buildError}
            onRetry={() => handleStartBuilding(handle)}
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
            error={publishError}
            publishing={publishing}
            onBack={() => setCurrentStep('studio')}
          />
        )}

        {currentStep === 'success' && (
          <PublishSuccessScreen 
            siteData={siteData}
            onGoToDashboard={() => setCurrentStep('sites')}
            onViewLiveSite={() => siteData.publicUrl && window.open(siteData.publicUrl, '_blank', 'noopener,noreferrer')}
          />
        )}

        {currentStep === 'sites' && (
          <MySitesScreen 
            onNewSite={() => setCurrentStep('start')}
            onPreviewSite={handlePreviewFromDashboard}
            onEditSite={handleEditFromDashboard}
            onLogin={returnToPublish ? () => {
              setReturnToPublish(false);
              setCurrentStep('publish');
            } : undefined}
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
