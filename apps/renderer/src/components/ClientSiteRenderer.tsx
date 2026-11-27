'use client';

import React from 'react';
import { SiteRenderer } from '@instasite/site-templates';
import type { SiteProjectConfig } from '@instasite/shared';

export interface ClientSiteRendererProps {
  config: SiteProjectConfig;
}

export function ClientSiteRenderer({ config }: ClientSiteRendererProps) {
  return <SiteRenderer config={config} />;
}
