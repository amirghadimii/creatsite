import React from 'react';
import { SiteProjectConfig } from '@instasite/shared';
import { ClassicTemplate } from './ClassicTemplate.js';

export interface CustomTemplateProps {
  config: SiteProjectConfig;
}

export const CustomTemplate: React.FC<CustomTemplateProps> = ({ config }) => {
  const customCss = config.design.customLayoutSpec?.customCssRules;

  return (
    <>
      {customCss && (
        <style dangerouslySetInnerHTML={{ __html: customCss }} />
      )}
      <ClassicTemplate config={config} />
    </>
  );
};
