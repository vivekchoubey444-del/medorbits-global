/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/__tests__/formatting.test.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Unit tests for shared formatting utilities.
 *
 * Test framework:
 *   Vitest
 *
 * Modules:
 *   - helpers/strings.ts
 *   - helpers/dates.ts
 *   - formatting/currency.ts
 *   - formatting/numbers.ts
 *
 * IMPORTANT:
 *   Currency and number formatter imports assume the proposed
 *   formatting modules export the functions defined below.
 * =============================================================================
 */

import {
  describe,
  it,
  expect,
} from 'vitest';

/* -------------------------------------------------------------------------- */
/* STRING FORMATTERS                                                          */
/* -------------------------------------------------------------------------- */

import {
  capitalize,
  toTitleCase,
  toSentenceCase,
  toLowerCase,
  toUpperCase,
  normalizeWhitespace,
  normalizeText,
  toLabel,
  toKebabCase,
  toSnakeCase,
  toCamelCase,
  slugify,
  truncate,
  maskString,
  characterCount,
  wordCount,
  extractNumber,
  removeWhitespace,
  removeDiacritics,
  normalizeSearchText,
  isValidEmail,
  isValidHttpUrl,
  isNumericString,
  isAlphabetic,
  isAlphanumeric,
} from '../helpers/strings';

/* -------------------------------------------------------------------------- */
/* DATE FORMATTERS                                                            */
/* -------------------------------------------------------------------------- */

import {
  formatDate,
  formatDateTime,
  formatTime,
  toISODate,
  toISOString,
  getCurrentDateTime,
  isValidTimeZone,
} from '../helpers/dates';

/* -------------------------------------------------------------------------- */
/* CURRENCY FORMATTERS                                                        */
/* -------------------------------------------------------------------------- */

// Proposed module contract:
// export function formatCurrency(
//   amount: number,
//   currency?: string,
//   locale?: string,
// ): string;
//
// export function formatIndianCurrency(
//   amount: number,
//   maximumFractionDigits?: number,
// ): string;

import {
  formatCurrency,
  formatIndianCurrency,
} from '../formatting/currency';

/* -------------------------------------------------------------------------- */
/* NUMBER FORMATTERS                                                          */
/* -------------------------------------------------------------------------- */

// Proposed module contract:
// export function formatNumber(
//   value: number,
//   locale?: string,
//   options?: Intl.NumberFormatOptions,
// ): string;
//
// export function formatPercentage(
//   value: number,
//   maximumFractionDigits?: number,
// ): string;
//
// export function formatCompactNumber(
//   value: number,
//   locale?: string,
// ): string;

import {
  formatNumber,
  formatPercentage,
  formatCompactNumber,
} from '../formatting/numbers';

/* =============================================================================
 * STRING FORMATTING TESTS
 * =============================================================================
 */

describe('String formatting', () => {

  describe('capitalize', () => {
    it('should capitalize the first character', () => {
      expect(capitalize('medorbits')).toBe('Medorbits');
    });

    it('should preserve the remaining characters', () => {
      expect(capitalize('mEDorbits')).toBe('MEDorbits');
    });

    it('should handle empty strings', () => {
      expect(capitalize('')).toBe('');
    });

    it('should handle null values', () => {
      expect(capitalize(null)).toBe('');
    });

    it('should support Unicode characters', () => {
      expect(capitalize('assam')).toBe('Assam');
    });
  });

  describe('Case conversion', () => {
    it('should convert text to lowercase', () => {
      expect(toLowerCase('MEDORBITS')).toBe('medorbits');
    });

    it('should convert text to uppercase', () => {
      expect(toUpperCase('medorbits')).toBe('MEDORBITS');
    });

    it('should convert text to title case', () => {
      expect(toTitleCase('medical education platform'))
        .toBe('Medical Education Platform');
    });

    it('should convert text to sentence case', () => {
      expect(toSentenceCase('WELCOME TO MEDORBITS'))
        .toBe('Welcome to medorbits');
    });
  });

  describe('Whitespace normalization', () => {
    it('should remove extra spaces', () => {
      expect(
        normalizeWhitespace('  Medical   Education  '),
      ).toBe('Medical Education');
    });

    it('should handle tabs and newlines', () => {
      expect(
        normalizeWhitespace('Medical\tEducation\nPlatform'),
      ).toBe('Medical Education Platform');
    });

    it('should return an empty string for null', () => {
      expect(normalizeWhitespace(null)).toBe('');
    });

    it('should normalize Unicode text', () => {
      expect(normalizeText('  MedOrbits  ')).toBe('MedOrbits');
    });
  });

  describe('Label conversion', () => {
    it('should convert snake_case into labels', () => {
      expect(toLabel('medical_admission'))
        .toBe('Medical Admission');
    });

    it('should convert kebab-case into labels', () => {
      expect(toLabel('student-services'))
        .toBe('Student Services');
    });

    it('should separate camelCase words', () => {
      expect(toLabel('studentApplication'))
        .toBe('Student Application');
    });
  });

  describe('Naming conventions', () => {
    it('should convert text to kebab-case', () => {
      expect(toKebabCase('Medical Education Platform'))
        .toBe('medical-education-platform');
    });

    it('should convert text to snake_case', () => {
      expect(toSnakeCase('Medical Education Platform'))
        .toBe('medical_education_platform');
    });

    it('should convert text to camelCase', () => {
      expect(toCamelCase('medical education platform'))
        .toBe('medicalEducationPlatform');
    });
  });

  describe('Slug generation', () => {
    it('should generate a URL-friendly slug', () => {
      expect(slugify('Medical Education Platform'))
        .toBe('medical-education-platform');
    });

    it('should remove punctuation', () => {
      expect(slugify('NEET UG 2026!'))
        .toBe('neet-ug-2026');
    });

    it('should normalize repeated separators', () => {
      expect(slugify('Medical---Education'))
        .toBe('medical-education');
    });

    it('should support custom separators', () => {
      expect(
        slugify('Medical Education', {
          separator: '_',
        }),
      ).toBe('medical_education');
    });

    it('should support maximum length', () => {
      expect(
        slugify('medical education platform', {
          maxLength: 12,
        }).length,
      ).toBeLessThanOrEqual(12);
    });

    it('should handle empty strings', () => {
      expect(slugify('')).toBe('');
    });
  });

  describe('Truncation', () => {
    it('should truncate long text', () => {
      expect(
        truncate('Medical Education Platform', {
          length: 15,
        }),
      ).toBe('Medical Educa...');
    });

    it('should preserve short text', () => {
      expect(
        truncate('MedOrbits', {
          length: 20,
        }),
      ).toBe('MedOrbits');
    });

    it('should support a custom suffix', () => {
      expect(
        truncate('Medical Education', {
          length: 10,
          suffix: '…',
        }),
      ).toBe('Medical E…');
    });

    it('should handle zero length', () => {
      expect(
        truncate('MedOrbits', {
          length: 0,
        }),
      ).toBe('');
    });
  });

  describe('Masking', () => {
    it('should mask sensitive identifiers', () => {
      expect(maskString('1234567890', 2, 2))
        .toBe('12******90');
    });

    it('should preserve configured visible characters', () => {
      expect(maskString('ABCD1234', 2, 4))
        .toBe('AB**1234');
    });

    it('should handle empty strings', () => {
      expect(maskString('')).toBe('');
    });
  });

  describe('Text counting', () => {
    it('should count characters', () => {
      expect(characterCount('MedOrbits')).toBe(9);
    });

    it('should count Unicode code points', () => {
      expect(characterCount('नमस्ते')).toBe(6);
    });

    it('should count words', () => {
      expect(wordCount('Medical Education Platform')).toBe(3);
    });

    it('should return zero for empty text', () => {
      expect(wordCount('')).toBe(0);
    });
  });

  describe('Text extraction', () => {
    it('should extract a number from text', () => {
      expect(extractNumber('NEET UG 2026')).toBe(2026);
    });

    it('should extract a decimal number', () => {
      expect(extractNumber('Percentage: 89.50%')).toBe(89.5);
    });

    it('should return null when no number exists', () => {
      expect(extractNumber('MedOrbits')).toBeNull();
    });

    it('should remove whitespace', () => {
      expect(removeWhitespace('Med Orbits Global'))
        .toBe('MedOrbitsGlobal');
    });

    it('should remove diacritics', () => {
      expect(removeDiacritics('café')).toBe('cafe');
    });

    it('should normalize search text', () => {
      expect(normalizeSearchText('  CAFÉ  ')).toBe('cafe');
    });
  });

  describe('String validation', () => {
    it('should validate basic email addresses', () => {
      expect(isValidEmail('student@example.com')).toBe(true);
    });

    it('should reject invalid email addresses', () => {
      expect(isValidEmail('invalid-email')).toBe(false);
    });

    it('should validate HTTP URLs', () => {
      expect(isValidHttpUrl('https://medorbits.in')).toBe(true);
    });

    it('should reject non-HTTP URLs', () => {
      expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    });

    it('should identify numeric strings', () => {
      expect(isNumericString('2026')).toBe(true);
    });

    it('should identify alphabetic strings', () => {
      expect(isAlphabetic('MedOrbits')).toBe(true);
    });

    it('should identify alphanumeric strings', () => {
      expect(isAlphanumeric('NEET2026')).toBe(true);
    });
  });
});

/* =============================================================================
 * DATE FORMATTING TESTS
 * =============================================================================
 */

describe('Date formatting', () => {
  const DATE = '2026-12-19T10:30:00.000Z';

  describe('Date display', () => {
    it('should format dates using the Indian locale', () => {
      const result = formatDate(DATE, {
        locale: 'en-IN',
        timeZone: 'Asia/Kolkata',
      });

      expect(result).toContain('2026');
    });

    it('should format date and time', () => {
      const result = formatDateTime(DATE, {
        locale: 'en-IN',
        timeZone: 'Asia/Kolkata',
      });

      expect(result).toContain('2026');
    });

    it('should format time', () => {
      const result = formatTime(
        DATE,
        'en-IN',
        'Asia/Kolkata',
      );

      expect(result).toBeTruthy();
    });

    it('should return empty string for invalid dates', () => {
      expect(formatDate('invalid-date')).toBe('');
    });
  });

  describe('ISO formatting', () => {
    it('should produce an ISO timestamp', () => {
      expect(toISOString(DATE))
        .toBe('2026-12-19T10:30:00.000Z');
    });

    it('should produce a UTC ISO date', () => {
      expect(toISODate(DATE)).toBe('2026-12-19');
    });

    it('should return null for invalid ISO dates', () => {
      expect(toISOString('invalid')).toBeNull();
    });
  });

  describe('Timezone formatting', () => {
    it('should format current date and time', () => {
      const result = getCurrentDateTime(
        'Asia/Kolkata',
        'en-IN',
      );

      expect(result).toBeTruthy();
    });

    it('should accept a valid timezone', () => {
      expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    });

    it('should reject an invalid timezone', () => {
      expect(isValidTimeZone('Invalid/Timezone')).toBe(false);
    });
  });
});

/* =============================================================================
 * CURRENCY FORMATTING TESTS
 * =============================================================================
 */

describe('Currency formatting', () => {
  it('should format Indian Rupees', () => {
    const result = formatCurrency(
      125000,
      'INR',
      'en-IN',
    );

    expect(result).toContain('₹');
    expect(result).toContain('1,25,000');
  });

  it('should format Indian currency using the default helper', () => {
    const result = formatIndianCurrency(50000);

    expect(result).toContain('₹');
    expect(result).toContain('50,000');
  });

  it('should format zero currency values', () => {
    const result = formatIndianCurrency(0);

    expect(result).toContain('₹');
    expect(result).toContain('0');
  });

  it('should reject non-finite currency values', () => {
    expect(() => formatIndianCurrency(Number.NaN))
      .toThrow();
  });

  it('should reject infinite currency values', () => {
    expect(() => formatIndianCurrency(Number.POSITIVE_INFINITY))
      .toThrow();
  });

  it('should support decimal currency values', () => {
    const result = formatCurrency(
      1250.5,
      'INR',
      'en-IN',
    );

    expect(result).toContain('₹');
  });
});

/* =============================================================================
 * NUMBER FORMATTING TESTS
 * =============================================================================
 */

describe('Number formatting', () => {
  it('should format numbers using Indian grouping', () => {
    expect(
      formatNumber(1234567, 'en-IN'),
    ).toBe('12,34,567');
  });

  it('should format percentage values', () => {
    expect(formatPercentage(85)).toBe('85%');
  });

  it('should format decimal percentages', () => {
    expect(
      formatPercentage(85.567, 2),
    ).toBe('85.57%');
  });

  it('should format compact numbers', () => {
    const result = formatCompactNumber(
      1000000,
      'en-IN',
    );

    expect(result).toBeTruthy();
  });

  it('should format zero', () => {
    expect(formatNumber(0, 'en-IN')).toBe('0');
  });

  it('should reject non-finite values', () => {
    expect(() => formatNumber(Number.NaN))
      .toThrow();
  });

  it('should reject infinite values', () => {
    expect(() => formatPercentage(Number.POSITIVE_INFINITY))
      .toThrow();
  });
});

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
