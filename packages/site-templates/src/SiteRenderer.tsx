import React, { useMemo } from 'react';
import { SiteProjectConfig } from '@instasite/shared';
import { ClassicTemplate } from './templates/ClassicTemplate.js';
import { ModernTemplate } from './templates/ModernTemplate.js';
import { MinimalTemplate } from './templates/MinimalTemplate.js';
import { CustomTemplate } from './templates/CustomTemplate.js';

export interface SiteRendererProps {
  config: SiteProjectConfig;
}

export const SiteRenderer: React.FC<SiteRendererProps> = ({ config }) => {
  const { design } = config;
  const tokens = design.tokens;

  // استایل‌های متغیرهای CSS و فونت محلی وزیرمتن
  const cssVariables = useMemo(() => {
    return {
      '--color-primary': tokens['--color-primary'],
      '--color-secondary': tokens['--color-secondary'],
      '--color-bg': tokens['--color-bg'],
      '--color-surface': tokens['--color-surface'],
      '--color-text': tokens['--color-text'],
    } as React.CSSProperties;
  }, [tokens]);

  const renderTemplate = () => {
    switch (design.template) {
      case 'modern':
        return <ModernTemplate config={config} />;
      case 'minimal':
        return <MinimalTemplate config={config} />;
      case 'custom':
        return <CustomTemplate config={config} />;
      case 'classic':
      default:
        return <ClassicTemplate config={config} />;
    }
  };

  return (
    <div
      dir="rtl"
      lang="fa"
      className="instasite-root w-full min-h-screen text-right overflow-x-hidden font-sans"
      style={cssVariables}
    >
      {renderTemplate()}
    </div>
  );
};
