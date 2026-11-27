import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESET_PALETTES,
  calculateContrastRatio,
  isWcagCompliant,
} from './palettes.js';

describe('Design System Palettes & Contrast Tests', () => {
  it('should have all 6 preset palettes defined', () => {
    const expected = [
      'wine-gold',
      'emerald-cream',
      'navy-silver',
      'terracotta-sand',
      'obsidian-amber',
      'teal-white',
    ];
    assert.deepEqual(Object.keys(PRESET_PALETTES), expected);
  });

  it('should ensure all 6 palettes satisfy WCAG AA contrast for text on surface/background', () => {
    for (const [id, palette] of Object.entries(PRESET_PALETTES)) {
      const textColor = palette.tokens['--color-text'];
      const surfaceColor = palette.tokens['--color-surface'];
      const bgColor = palette.tokens['--color-bg'];

      const ratioOnSurface = calculateContrastRatio(textColor, surfaceColor);
      const ratioOnBg = calculateContrastRatio(textColor, bgColor);

      assert.ok(
        ratioOnSurface >= 4.5,
        `Palette ${id} text-to-surface contrast is ${ratioOnSurface}, expected >= 4.5`
      );
      assert.ok(
        ratioOnBg >= 4.5,
        `Palette ${id} text-to-bg contrast is ${ratioOnBg}, expected >= 4.5`
      );
    }
  });

  it('should correctly validate isWcagCompliant helper', () => {
    // Pure black (#000000) on pure white (#ffffff) ratio is 21.0
    assert.equal(calculateContrastRatio('#000000', '#ffffff'), 21);
    assert.ok(isWcagCompliant('#000000', '#ffffff', 'AAA'));
  });
});
