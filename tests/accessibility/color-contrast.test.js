/**
 * MedOrbits -- Color Contrast Accessibility Tests
 *
 * File: tests/accessibility/color-contrast.test.js
 * Runtime: Node.js >= 22.19
 * Test runner: Node.js built-in test runner
 * Module format: ES Modules
 *
 * Purpose:
 *   Validate color parsing and WCAG contrast calculations.
 *
 * Standards:
 *   WCAG 2.2 Level AA
 *
 * Contrast requirements:
 *   Normal text:       4.5:1
 *   Large text:        3.0:1
 *   UI components:     3.0:1
 *
 * Limitations:
 *   These tests validate the contrast calculation utilities.
 *   They do not independently inspect rendered application pages,
 *   computed CSS styles, images, gradients, or dynamic UI states.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

const WCAG_THRESHOLDS = Object.freeze({
  normalText: 4.5,
  largeText: 3.0,
  uiComponents: 3.0,
});

const FLOAT_TOLERANCE = 0.02;

/**
 * Validate a numeric color channel.
 *
 * @param {number} value
 * @returns {number}
 */
function validateChannel(value) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 255
  ) {
    throw new TypeError(
      'Color channels must be finite numbers between 0 and 255.',
    );
  }

  return value;
}

/**
 * Convert an RGB color to a normalized color object.
 *
 * @param {number} red
 * @param {number} green
 * @param {number} blue
 * @returns {{r:number,g:number,b:number}}
 */
function rgb(red, green, blue) {
  return {
    r: validateChannel(red),
    g: validateChannel(green),
    b: validateChannel(blue),
  };
}

/**
 * Parse hexadecimal colors.
 *
 * Supported formats:
 *   #RGB
 *   #RGBA
 *   #RRGGBB
 *   #RRGGBBAA
 *
 * Alpha is intentionally ignored for contrast calculations.
 *
 * @param {string} value
 * @returns {{r:number,g:number,b:number}}
 */
function parseHexColor(value) {
  if (typeof value !== 'string') {
    throw new TypeError('Hexadecimal color must be a string.');
  }

  const normalized = value.trim().replace(/^#/, '');

  if (!/^(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(normalized)) {
    throw new TypeError(
      `Unsupported hexadecimal color: ${value}`,
    );
  }

  let hex = normalized;

  if (hex.length === 3 || hex.length === 4) {
    hex = hex
      .slice(0, 3)
      .split('')
      .map((channel) => channel + channel)
      .join('');
  } else if (hex.length === 8) {
    hex = hex.slice(0, 6);
  }

  return rgb(
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  );
}

/**
 * Parse RGB and RGBA CSS color strings.
 *
 * Supported examples:
 *   rgb(255, 255, 255)
 *   rgba(0, 0, 0, 0.5)
 *   rgb(100% 50% 0%)
 *
 * Alpha is intentionally ignored. Transparent colors must be
 * composited against their actual background before contrast
 * can be calculated correctly.
 *
 * @param {string} value
 * @returns {{r:number,g:number,b:number}}
 */
function parseRgbColor(value) {
  if (typeof value !== 'string') {
    throw new TypeError('RGB color must be a string.');
  }

  const match = value.trim().match(
    /^rgba?\(\s*([^)]*)\s*\)$/i,
  );

  if (!match) {
    throw new TypeError(`Invalid RGB color: ${value}`);
  }

  const channels = match[1]
    .replace(/\s*\/\s*/, ',')
    .split(/[\s,]+/)
    .filter(Boolean);

  if (channels.length !== 3 && channels.length !== 4) {
    throw new TypeError(
      `RGB color must contain three channels: ${value}`,
    );
  }

  const parsed = channels.slice(0, 3).map((channel) => {
    const percentage = channel.endsWith('%');
    const numeric = Number.parseFloat(channel);

    if (!Number.isFinite(numeric)) {
      throw new TypeError(`Invalid RGB channel: ${channel}`);
    }

    if (percentage) {
      if (numeric < 0 || numeric > 100) {
        throw new TypeError(
          `RGB percentage out of range: ${channel}`,
        );
      }

      return (numeric / 100) * 255;
    }

    return validateChannel(numeric);
  });

  return rgb(...parsed);
}

/**
 * Parse supported CSS color formats.
 *
 * @param {string} value
 * @returns {{r:number,g:number,b:number}}
 */
function parseColor(value) {
  if (typeof value !== 'string') {
    throw new TypeError('Color value must be a string.');
  }

  const normalized = value.trim().toLowerCase();

  if (normalized.startsWith('#')) {
    return parseHexColor(normalized);
  }

  if (/^rgba?\(/.test(normalized)) {
    return parseRgbColor(normalized);
  }

  const namedColors = {
    black: '#000000',
    white: '#ffffff',
    red: '#ff0000',
    green: '#008000',
    blue: '#0000ff',
    transparent: null,
  };

  if (
    Object.prototype.hasOwnProperty.call(
      namedColors,
      normalized,
    )
  ) {
    if (normalized === 'transparent') {
      throw new TypeError(
        'Transparent colors require background compositing.',
      );
    }

    return parseHexColor(namedColors[normalized]);
  }

  throw new TypeError(
    `Unsupported CSS color format: ${value}`,
  );
}

/**
 * Convert an sRGB channel to linear RGB.
 *
 * @param {number} channel
 * @returns {number}
 */
function linearizeChannel(channel) {
  const normalized = channel / 255;

  if (normalized <= 0.04045) {
    return normalized / 12.92;
  }

  return ((normalized + 0.055) / 1.055) ** 2.4;
}

/**
 * Calculate relative luminance according to WCAG.
 *
 * @param {{r:number,g:number,b:number}} color
 * @returns {number}
 */
function relativeLuminance(color) {
  const red = linearizeChannel(color.r);
  const green = linearizeChannel(color.g);
  const blue = linearizeChannel(color.b);

  return (
    0.2126 * red +
    0.7152 * green +
    0.0722 * blue
  );
}

/**
 * Calculate WCAG contrast ratio.
 *
 * @param {string|object} foreground
 * @param {string|object} background
 * @returns {number}
 */
function calculateContrastRatio(foreground, background) {
  const foregroundColor =
    typeof foreground === 'string'
      ? parseColor(foreground)
      : rgb(foreground.r, foreground.g, foreground.b);

  const backgroundColor =
    typeof background === 'string'
      ? parseColor(background)
      : rgb(background.r, background.g, background.b);

  const foregroundLuminance =
    relativeLuminance(foregroundColor);

  const backgroundLuminance =
    relativeLuminance(backgroundColor);

  const lighter = Math.max(
    foregroundLuminance,
    backgroundLuminance,
  );

  const darker = Math.min(
    foregroundLuminance,
    backgroundLuminance,
  );

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check normal text contrast.
 */
function meetsNormalTextContrast(foreground, background) {
  return (
    calculateContrastRatio(foreground, background) >=
    WCAG_THRESHOLDS.normalText
  );
}

/**
 * Check large text contrast.
 */
function meetsLargeTextContrast(foreground, background) {
  return (
    calculateContrastRatio(foreground, background) >=
    WCAG_THRESHOLDS.largeText
  );
}

/**
 * Check UI component contrast.
 */
function meetsUIContrast(foreground, background) {
  return (
    calculateContrastRatio(foreground, background) >=
    WCAG_THRESHOLDS.uiComponents
  );
}

/**
 * Compare floating-point values with tolerance.
 */
function approximatelyEqual(actual, expected, tolerance = FLOAT_TOLERANCE) {
  return Math.abs(actual - expected) <= tolerance;
}

test('MedOrbits color contrast accessibility', async (suite) => {
  await suite.test('WCAG thresholds', async (t) => {
    await t.test('normal text requires 4.5:1 contrast', () => {
      assert.equal(WCAG_THRESHOLDS.normalText, 4.5);
    });

    await t.test('large text requires 3:1 contrast', () => {
      assert.equal(WCAG_THRESHOLDS.largeText, 3.0);
    });

    await t.test('UI components require 3:1 contrast', () => {
      assert.equal(WCAG_THRESHOLDS.uiComponents, 3.0);
    });
  });

  await suite.test('hexadecimal color parsing', async (t) => {
    await t.test('parses six-digit hexadecimal colors', () => {
      assert.deepEqual(parseHexColor('#ffffff'), {
        r: 255,
        g: 255,
        b: 255,
      });
    });

    await t.test('parses three-digit hexadecimal colors', () => {
      assert.deepEqual(parseHexColor('#000'), {
        r: 0,
        g: 0,
        b: 0,
      });
    });

    await t.test('parses eight-digit hexadecimal colors', () => {
      assert.deepEqual(parseHexColor('#ff000080'), {
        r: 255,
        g: 0,
        b: 0,
      });
    });

    await t.test('parses four-digit hexadecimal colors', () => {
      assert.deepEqual(parseHexColor('#0f08'), {
        r: 0,
        g: 255,
        b: 0,
      });
    });

    await t.test('rejects malformed hexadecimal colors', () => {
      assert.throws(
        () => parseHexColor('#12'),
        TypeError,
      );

      assert.throws(
        () => parseHexColor('#gggggg'),
        TypeError,
      );

      assert.throws(
        () => parseHexColor('not-a-color'),
        TypeError,
      );
    });
  });

  await suite.test('RGB color parsing', async (t) => {
    await t.test('parses RGB colors', () => {
      assert.deepEqual(
        parseRgbColor('rgb(255, 0, 128)'),
        {
          r: 255,
          g: 0,
          b: 128,
        },
      );
    });

    await t.test('parses RGBA colors without alpha compositing', () => {
      assert.deepEqual(
        parseRgbColor('rgba(0, 0, 0, 0.5)'),
        {
          r: 0,
          g: 0,
          b: 0,
        },
      );
    });

    await t.test('parses percentage-based RGB channels', () => {
      assert.deepEqual(
        parseRgbColor('rgb(100% 50% 0%)'),
        {
          r: 255,
          g: 127.5,
          b: 0,
        },
      );
    });

    await t.test('rejects invalid RGB channel values', () => {
      assert.throws(
        () => parseRgbColor('rgb(256, 0, 0)'),
        TypeError,
      );

      assert.throws(
        () => parseRgbColor('rgb(-1, 0, 0)'),
        TypeError,
      );

      assert.throws(
        () => parseRgbColor('rgb(10, 20)'),
        TypeError,
      );
    });
  });

  await suite.test('CSS color parsing', async (t) => {
    await t.test('supports basic named colors', () => {
      assert.deepEqual(parseColor('white'), {
        r: 255,
        g: 255,
        b: 255,
      });

      assert.deepEqual(parseColor('black'), {
        r: 0,
        g: 0,
        b: 0,
      });
    });

    await t.test('rejects unsupported named colors', () => {
      assert.throws(
        () => parseColor('rebeccapurple'),
        TypeError,
      );
    });

    await t.test('rejects transparent colors without compositing', () => {
      assert.throws(
        () => parseColor('transparent'),
        TypeError,
      );
    });
  });

  await suite.test('relative luminance', async (t) => {
    await t.test('black has zero relative luminance', () => {
      assert.equal(
        relativeLuminance(rgb(0, 0, 0)),
        0,
      );
    });

    await t.test('white has unit relative luminance', () => {
      assert.ok(
        approximatelyEqual(
          relativeLuminance(rgb(255, 255, 255)),
          1,
        ),
      );
    });

    await t.test('luminance remains within valid bounds', () => {
      const samples = [
        rgb(0, 0, 0),
        rgb(255, 255, 255),
        rgb(128, 128, 128),
        rgb(113, 59, 80),
        rgb(243, 238, 231),
      ];

      for (const color of samples) {
        const luminance = relativeLuminance(color);

        assert.ok(luminance >= 0);
        assert.ok(luminance <= 1);
      }
    });
  });

  await suite.test('WCAG contrast ratio calculations', async (t) => {
    await t.test('black against white produces 21:1', () => {
      const ratio = calculateContrastRatio(
        '#000000',
        '#ffffff',
      );

      assert.ok(approximatelyEqual(ratio, 21));
    });

    await t.test('white against black produces the same ratio', () => {
      const ratio = calculateContrastRatio(
        '#ffffff',
        '#000000',
      );

      assert.ok(approximatelyEqual(ratio, 21));
    });

    await t.test('identical colors produce 1:1', () => {
      const ratio = calculateContrastRatio(
        '#713b50',
        '#713b50',
      );

      assert.ok(approximatelyEqual(ratio, 1));
    });

    await t.test('contrast ratios are never below 1:1', () => {
      const ratio = calculateContrastRatio(
        '#777777',
        '#999999',
      );

      assert.ok(ratio >= 1);
    });

    await t.test('rejects invalid color objects', () => {
      assert.throws(
        () => calculateContrastRatio(
          { r: 256, g: 0, b: 0 },
          '#ffffff',
        ),
        TypeError,
      );
    });
  });

  await suite.test('WCAG text contrast decisions', async (t) => {
    await t.test('black text on white passes normal text contrast', () => {
      assert.equal(
        meetsNormalTextContrast('#000000', '#ffffff'),
        true,
      );
    });

    await t.test('white text on light grey fails normal text contrast', () => {
      assert.equal(
        meetsNormalTextContrast('#ffffff', '#eeeeee'),
        false,
      );
    });

    await t.test('large text uses the 3:1 threshold', () => {
      assert.equal(
        meetsLargeTextContrast('#595959', '#ffffff'),
        true,
      );
    });

    await t.test('large text rejects insufficient contrast', () => {
      assert.equal(
        meetsLargeTextContrast('#aaaaaa', '#ffffff'),
        false,
      );
    });
  });

  await suite.test('WCAG UI component contrast decisions', async (t) => {
    await t.test('high-contrast UI boundaries pass', () => {
      assert.equal(
        meetsUIContrast('#000000', '#ffffff'),
        true,
      );
    });

    await t.test('low-contrast UI boundaries fail', () => {
      assert.equal(
        meetsUIContrast('#cccccc', '#ffffff'),
        false,
      );
    });
  });

  await suite.test('MedOrbits reference palette calculations', async (t) => {
    const palette = {
      maroon: '#713B50',
      champagne: '#F3EEE7',
    };

    await t.test('calculates the reference palette contrast', () => {
      const ratio = calculateContrastRatio(
        palette.maroon,
        palette.champagne,
      );

      assert.ok(Number.isFinite(ratio));
      assert.ok(ratio >= 1);
    });

    await t.test('reports normal text compliance accurately', () => {
      const ratio = calculateContrastRatio(
        palette.maroon,
        palette.champagne,
      );

      assert.equal(
        ratio >= WCAG_THRESHOLDS.normalText,
        meetsNormalTextContrast(
          palette.maroon,
          palette.champagne,
        ),
      );
    });

    await t.test('does not assume the reference palette passes WCAG', () => {
      const ratio = calculateContrastRatio(
        palette.maroon,
        palette.champagne,
      );

      assert.ok(ratio > 0);
      assert.ok(ratio <= 21);
    });
  });
});

export {
  WCAG_THRESHOLDS,
  parseHexColor,
  parseRgbColor,
  parseColor,
  relativeLuminance,
  calculateContrastRatio,
  meetsNormalTextContrast,
  meetsLargeTextContrast,
  meetsUIContrast,
};
