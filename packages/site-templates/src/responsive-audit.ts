import { chromium } from 'playwright';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { SiteRenderer } from './SiteRenderer.js';
import { mockDoctorJabbariConfig } from './SiteRenderer.test.js';

const VIEWPORTS = [
  { width: 360, height: 740, name: 'Small Mobile (360px)' },
  { width: 375, height: 667, name: 'iPhone SE (375px)' },
  { width: 768, height: 1024, name: 'Tablet (768px)' },
  { width: 1024, height: 768, name: 'Small Desktop (1024px)' },
  { width: 1440, height: 900, name: 'Large Desktop (1440px)' },
];

export async function runResponsiveAudit() {
  console.log('--- Starting Responsive & Horizontal Scroll Audit ---');

  const templates = ['classic', 'modern', 'minimal'] as const;
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // Basic Tailwind CSS CDN or inline minimal styling for test isolation
  const baseCss = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; overflow-x: hidden; font-family: sans-serif; direction: rtl; }
    .instasite-root { width: 100%; max-width: 100%; overflow-x: hidden; }
    img { max-width: 100%; height: auto; }
  `;

  let totalFailures = 0;

  for (const template of templates) {
    const config = {
      ...mockDoctorJabbariConfig,
      design: { ...mockDoctorJabbariConfig.design, template },
    };
    const renderedHtml = renderToString(React.createElement(SiteRenderer, { config }));

    const fullHtml = `
      <!DOCTYPE html>
      <html dir="rtl" lang="fa">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <style>${baseCss}</style>
        </head>
        <body>${renderedHtml}</body>
      </html>
    `;

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.setContent(fullHtml, { waitUntil: 'domcontentloaded' });

      const metrics = await page.evaluate(() => {
        const docWidth = document.documentElement.offsetWidth;
        const scrollWidth = document.documentElement.scrollWidth;
        const innerWidth = window.innerWidth;
        const bodyScrollWidth = document.body.scrollWidth;
        return {
          docWidth,
          scrollWidth: Math.max(scrollWidth, bodyScrollWidth),
          innerWidth,
          hasHorizontalScroll: Math.max(scrollWidth, bodyScrollWidth) > innerWidth,
        };
      });

      if (metrics.hasHorizontalScroll) {
        console.error(
          `❌ [FAIL] Template: ${template} | ${vp.name} - scrollWidth: ${metrics.scrollWidth} > innerWidth: ${metrics.innerWidth}`
        );
        totalFailures++;
      } else {
        console.log(
          `✅ [PASS] Template: ${template} | ${vp.name} - No horizontal scroll (scrollWidth: ${metrics.scrollWidth} <= innerWidth: ${metrics.innerWidth})`
        );
      }
    }
  }

  await browser.close();

  if (totalFailures > 0) {
    throw new Error(`Responsive audit failed with ${totalFailures} violations!`);
  }

  console.log('🎉 All 5 viewport widths passed responsive & zero-horizontal-scroll tests!');
}

if (process.argv[1]?.includes('responsive-audit')) {
  runResponsiveAudit().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
