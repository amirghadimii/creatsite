/**
 * studio.ts
 *
 * Task 3.2 — Template/Studio Application
 *
 * Applies a chosen templateId + paletteId + section toggles to a SiteProjectConfig
 * and returns the updated config.
 * Rejects invalid template or palette IDs with typed StudioApplicationError.
 */

import type { SiteProjectConfig, TemplateType, SectionConfig } from '@instasite/shared';
import { PRESET_PALETTES } from '@instasite/design-system';

export const VALID_TEMPLATES: readonly TemplateType[] = ['classic', 'modern', 'minimal', 'custom'] as const;

export type StudioErrorCode =
  | 'INVALID_TEMPLATE_ID'
  | 'INVALID_PALETTE_ID'
  | 'INVALID_SECTION_KEY';

export class StudioApplicationError extends Error {
  public readonly code: StudioErrorCode;
  public readonly details?: string;

  constructor(code: StudioErrorCode, details?: string) {
    super(`[StudioApplicationError:${code}]${details ? ' ' + details : ''}`);
    this.name = 'StudioApplicationError';
    this.code = code;
    this.details = details;
  }
}

export interface StudioApplicationOptions {
  templateId?: string;
  paletteId?: string;
  sections?: Record<string, boolean>; // e.g. { hero: true, faq: true, booking: false }
}

/**
 * Validates and applies templateId, paletteId, and section toggles to a SiteProjectConfig.
 * Returns a new immutably updated SiteProjectConfig.
 */
export function applyStudioSettings(
  currentConfig: SiteProjectConfig,
  options: StudioApplicationOptions
): SiteProjectConfig {
  let updatedDesign = { ...currentConfig.design };

  // 1. Validate and apply templateId if provided
  if (options.templateId !== undefined) {
    if (!VALID_TEMPLATES.includes(options.templateId as TemplateType)) {
      throw new StudioApplicationError(
        'INVALID_TEMPLATE_ID',
        `Unknown template "${options.templateId}". Valid templates: ${VALID_TEMPLATES.join(', ')}`
      );
    }
    updatedDesign.template = options.templateId as TemplateType;
  }

  // 2. Validate and apply paletteId if provided
  if (options.paletteId !== undefined) {
    const palette = PRESET_PALETTES[options.paletteId];
    if (!palette) {
      const validPaletteIds = Object.keys(PRESET_PALETTES).join(', ');
      throw new StudioApplicationError(
        'INVALID_PALETTE_ID',
        `Unknown palette "${options.paletteId}". Valid palettes: ${validPaletteIds}`
      );
    }
    updatedDesign.paletteId = options.paletteId;
    updatedDesign.tokens = { ...palette.tokens };
  }

  // 3. Validate and apply section toggles if provided
  let updatedSectionsOrder = currentConfig.sectionsOrder.map((s) => ({ ...s }));
  if (options.sections !== undefined) {
    const validSectionKeys = currentConfig.sectionsOrder.map((s) => s.key as string);
    for (const [key, enabled] of Object.entries(options.sections)) {
      const target = updatedSectionsOrder.find((s) => s.key === key);
      if (!target) {
        throw new StudioApplicationError(
          'INVALID_SECTION_KEY',
          `Unknown section key "${key}". Valid section keys: ${validSectionKeys.join(', ')}`
        );
      }
      target.enabled = Boolean(enabled);
    }
  }

  return {
    ...currentConfig,
    design: updatedDesign,
    sectionsOrder: updatedSectionsOrder,
  };
}
