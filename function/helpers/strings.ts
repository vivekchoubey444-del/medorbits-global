/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/helpers/strings.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Centralized string manipulation and text processing utilities.
 *
 * Standards:
 *   - Native JavaScript APIs only.
 *   - No external dependencies.
 *   - Unicode-aware transformations where practical.
 *   - Immutable operations.
 *   - Safe handling of null and undefined inputs.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type StringInput = string | null | undefined;

export type LetterCase =
  | 'lower'
  | 'upper'
  | 'title'
  | 'sentence';

export interface SlugOptions {
  separator?: string;
  lowercase?: boolean;
  maxLength?: number;
}

export interface TruncateOptions {
  length?: number;
  suffix?: string;
  preserveWords?: boolean;
}

export interface HighlightMatch {
  text: string;
  matched: boolean;
}

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

export const STRING_CONSTANTS = {
  DEFAULT_LOCALE: 'en-IN',
  DEFAULT_SEPARATOR: '-',
  DEFAULT_TRUNCATE_SUFFIX: '...',
  DEFAULT_MAX_LENGTH: 160,
  DEFAULT_SEARCH_MIN_LENGTH: 2,
} as const;

/* -------------------------------------------------------------------------- */
/* INTERNAL HELPERS                                                           */
/* -------------------------------------------------------------------------- */

function normalizeUnicode(value: string): string {
  return value.normalize('NFKC');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* -------------------------------------------------------------------------- */
/* BASIC UTILITIES                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Converts a value into a safe string.
 */
export function toString(
  value: unknown,
  fallback = '',
): string {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === 'string') {
    return value;
  }

  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }

  return fallback;
}

/**
 * Removes leading and trailing whitespace.
 */
export function trim(value: StringInput): string {
  return value?.trim() ?? '';
}

/**
 * Removes leading whitespace.
 */
export function trimStart(value: StringInput): string {
  return value?.trimStart() ?? '';
}

/**
 * Removes trailing whitespace.
 */
export function trimEnd(value: StringInput): string {
  return value?.trimEnd() ?? '';
}

/**
 * Checks whether a string is empty or contains only whitespace.
 */
export function isBlank(value: StringInput): boolean {
  return value === null ||
    value === undefined ||
    value.trim().length === 0;
}

/**
 * Checks whether a value is a non-empty string.
 */
export function isNonEmptyString(
  value: unknown,
): value is string {
  return typeof value === 'string' &&
    value.trim().length > 0;
}

/**
 * Returns a fallback for empty strings.
 */
export function defaultString(
  value: StringInput,
  fallback = '',
): string {
  return isBlank(value) ? fallback : value.trim();
}

/* -------------------------------------------------------------------------- */
/* CASE CONVERSION                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Converts text to lowercase.
 */
export function toLowerCase(
  value: StringInput,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  return (value ?? '').toLocaleLowerCase(locale);
}

/**
 * Converts text to uppercase.
 */
export function toUpperCase(
  value: StringInput,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  return (value ?? '').toLocaleUpperCase(locale);
}

/**
 * Converts the first character to uppercase.
 */
export function capitalize(
  value: StringInput,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  const text = value ?? '';

  if (!text) {
    return '';
  }

  const characters = Array.from(text);

  return (
    characters[0].toLocaleUpperCase(locale) +
    characters.slice(1).join('')
  );
}

/**
 * Converts text to title case.
 */
export function toTitleCase(
  value: StringInput,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  return (value ?? '').toLocaleLowerCase(locale).replace(
    /(^|[\s\-–--])([\p{L}\p{N}])/gu,
    (_, separator: string, character: string) =>
      separator + character.toLocaleUpperCase(locale),
  );
}

/**
 * Converts text to sentence case.
 */
export function toSentenceCase(
  value: StringInput,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  const text = (value ?? '').toLocaleLowerCase(locale);

  return capitalize(text, locale);
}

/**
 * Converts text to the requested case format.
 */
export function convertCase(
  value: StringInput,
  format: LetterCase,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  switch (format) {
    case 'lower':
      return toLowerCase(value, locale);

    case 'upper':
      return toUpperCase(value, locale);

    case 'title':
      return toTitleCase(value, locale);

    case 'sentence':
      return toSentenceCase(value, locale);

    default: {
      const exhaustiveCheck: never = format;
      return exhaustiveCheck;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* NORMALIZATION                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Normalizes Unicode text.
 */
export function normalizeText(
  value: StringInput,
): string {
  return normalizeUnicode(value ?? '').trim();
}

/**
 * Collapses consecutive whitespace into one space.
 */
export function normalizeWhitespace(
  value: StringInput,
): string {
  return (value ?? '')
    .replace(/\s+/gu, ' ')
    .trim();
}

/**
 * Removes leading and trailing punctuation.
 */
export function trimPunctuation(
  value: StringInput,
): string {
  return (value ?? '')
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
    .trim();
}

/**
 * Removes Unicode combining marks.
 *
 * Useful for search normalization, but not suitable
 * for preserving exact original text.
 */
export function removeDiacritics(
  value: StringInput,
): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/**
 * Produces normalized text suitable for basic search.
 */
export function normalizeSearchText(
  value: StringInput,
  locale = STRING_CONSTANTS.DEFAULT_LOCALE,
): string {
  return removeDiacritics(
    normalizeWhitespace(value),
  ).toLocaleLowerCase(locale);
}

/* -------------------------------------------------------------------------- */
/* SLUG GENERATION                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Converts text into a URL-friendly slug.
 *
 * Intended for display identifiers, not security tokens.
 */
export function slugify(
  value: StringInput,
  options: SlugOptions = {},
): string {
  const {
    separator = STRING_CONSTANTS.DEFAULT_SEPARATOR,
    lowercase = true,
    maxLength,
  } = options;

  if (!separator || /[\s]/u.test(separator)) {
    throw new RangeError(
      'Slug separator must be non-empty and contain no whitespace.',
    );
  }

  let result = normalizeUnicode(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, separator)
    .replace(
      new RegExp(`(?:${escapeRegExp(separator)})+`, 'gu'),
      separator,
    )
    .replace(
      new RegExp(`^${escapeRegExp(separator)}|${escapeRegExp(separator)}$`, 'gu'),
      '',
    );

  if (lowercase) {
    result = result.toLocaleLowerCase();
  }

  if (maxLength !== undefined) {
    if (!Number.isInteger(maxLength) || maxLength < 0) {
      throw new RangeError(
        'Maximum slug length must be a non-negative integer.',
      );
    }

    result = Array.from(result).slice(0, maxLength).join('');

    result = result.replace(
      new RegExp(`${escapeRegExp(separator)}$`, 'u'),
      '',
    );
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* TRUNCATION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Truncates a string to a maximum character count.
 */
export function truncate(
  value: StringInput,
  options: TruncateOptions = {},
): string {
  const {
    length = STRING_CONSTANTS.DEFAULT_MAX_LENGTH,
    suffix = STRING_CONSTANTS.DEFAULT_TRUNCATE_SUFFIX,
    preserveWords = false,
  } = options;

  if (!Number.isInteger(length) || length < 0) {
    throw new RangeError(
      'Truncation length must be a non-negative integer.',
    );
  }

  const text = value ?? '';
  const characters = Array.from(text);

  if (characters.length <= length) {
    return text;
  }

  if (length === 0) {
    return '';
  }

  const suffixCharacters = Array.from(suffix);
  const availableLength = Math.max(
    0,
    length - suffixCharacters.length,
  );

  let result = characters
    .slice(0, availableLength)
    .join('');

  if (preserveWords) {
    result = result.replace(/\s+\S*$/u, '');
  }

  return result.trimEnd() + suffix;
}

/* -------------------------------------------------------------------------- */
/* SEARCH                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Checks whether text contains a search query.
 */
export function includesText(
  value: StringInput,
  query: StringInput,
  caseSensitive = false,
): boolean {
  const text = value ?? '';
  const search = query ?? '';

  if (!search) {
    return true;
  }

  return caseSensitive
    ? text.includes(search)
    : normalizeSearchText(text).includes(
        normalizeSearchText(search),
      );
}

/**
 * Checks whether text starts with a prefix.
 */
export function startsWithText(
  value: StringInput,
  prefix: StringInput,
  caseSensitive = false,
): boolean {
  const text = value ?? '';
  const search = prefix ?? '';

  if (!search) {
    return true;
  }

  return caseSensitive
    ? text.startsWith(search)
    : normalizeSearchText(text).startsWith(
        normalizeSearchText(search),
      );
}

/**
 * Checks whether text ends with a suffix.
 */
export function endsWithText(
  value: StringInput,
  suffix: StringInput,
  caseSensitive = false,
): boolean {
  const text = value ?? '';
  const search = suffix ?? '';

  if (!search) {
    return true;
  }

  return caseSensitive
    ? text.endsWith(search)
    : normalizeSearchText(text).endsWith(
        normalizeSearchText(search),
      );
}

/**
 * Highlights matching portions of text.
 *
 * Returns text segments; rendering and HTML escaping
 * must be handled by the UI layer.
 */
export function highlightMatches(
  value: StringInput,
  query: StringInput,
): HighlightMatch[] {
  const text = value ?? '';
  const search = query ?? '';

  if (!search) {
    return [{ text, matched: false }];
  }

  const expression = new RegExp(
    `(${escapeRegExp(search)})`,
    'giu',
  );

  const segments = text.split(expression);

  return segments
    .filter((segment) => segment.length > 0)
    .map((segment) => ({
      text: segment,
      matched: segment.toLocaleLowerCase() ===
        search.toLocaleLowerCase(),
    }));
}

/* -------------------------------------------------------------------------- */
/* VALIDATION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Basic email syntax check.
 *
 * Use backend validation for actual account verification.
 */
export function isValidEmail(
  value: StringInput,
): boolean {
  const email = trim(value);

  if (
    !email ||
    email.length > 254 ||
    /\s/u.test(email)
  ) {
    return false;
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email);
}

/**
 * Basic HTTP/HTTPS URL validation.
 */
export function isValidHttpUrl(
  value: StringInput,
): boolean {
  if (!value) {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === 'http:' ||
      url.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

/**
 * Checks whether a string contains only numeric digits.
 */
export function isNumericString(
  value: StringInput,
): boolean {
  return value !== null &&
    value !== undefined &&
    /^\d+$/u.test(value);
}

/**
 * Checks whether a string contains only alphabetic characters.
 */
export function isAlphabetic(
  value: StringInput,
): boolean {
  return value !== null &&
    value !== undefined &&
    /^\p{L}+$/u.test(value);
}

/**
 * Checks whether a string contains only alphanumeric characters.
 */
export function isAlphanumeric(
  value: StringInput,
): boolean {
  return value !== null &&
    value !== undefined &&
    /^[\p{L}\p{N}]+$/u.test(value);
}

/**
 * Checks a string length against inclusive limits.
 */
export function isLengthBetween(
  value: StringInput,
  minimum: number,
  maximum: number,
): boolean {
  if (
    !Number.isInteger(minimum) ||
    !Number.isInteger(maximum) ||
    minimum < 0 ||
    maximum < minimum
  ) {
    return false;
  }

  const length = Array.from(value ?? '').length;

  return length >= minimum && length <= maximum;
}

/* -------------------------------------------------------------------------- */
/* FORMATTING                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Formats a string as a human-readable label.
 */
export function toLabel(
  value: StringInput,
): string {
  return (value ?? '')
    .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
    .replace(/[_-]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(
      /(^|[\s])([\p{L}\p{N}])/gu,
      (_, separator: string, character: string) =>
        separator + character.toLocaleUpperCase(),
    );
}

/**
 * Converts camelCase or PascalCase into kebab-case.
 */
export function toKebabCase(
  value: StringInput,
): string {
  return (value ?? '')
    .replace(/([a-z0-9])([A-Z])/gu, '$1-$2')
    .replace(/[\s_]+/gu, '-')
    .toLocaleLowerCase()
    .replace(/-+/gu, '-')
    .replace(/^-|-$/gu, '');
}

/**
 * Converts text into snake_case.
 */
export function toSnakeCase(
  value: StringInput,
): string {
  return (value ?? '')
    .replace(/([a-z0-9])([A-Z])/gu, '$1_$2')
    .replace(/[\s-]+/gu, '_')
    .toLocaleLowerCase()
    .replace(/_+/gu, '_')
    .replace(/^_|_$/gu, '');
}

/**
 * Converts text into camelCase.
 */
export function toCamelCase(
  value: StringInput,
): string {
  const words = (value ?? '')
    .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
    .split(/[\s_-]+/u)
    .filter(Boolean);

  return words
    .map((word, index) => {
      const lower = word.toLocaleLowerCase();

      return index === 0
        ? lower
        : capitalize(lower);
    })
    .join('');
}

/**
 * Converts text into a masked string.
 *
 * Useful for display-only masking of identifiers.
 */
export function maskString(
  value: StringInput,
  visibleStart = 0,
  visibleEnd = 4,
  maskCharacter = '*',
): string {
  const text = value ?? '';
  const characters = Array.from(text);

  if (
    !Number.isInteger(visibleStart) ||
    !Number.isInteger(visibleEnd) ||
    visibleStart < 0 ||
    visibleEnd < 0
  ) {
    throw new RangeError(
      'Visible character counts must be non-negative integers.',
    );
  }

  if (maskCharacter.length === 0) {
    throw new RangeError(
      'Mask character cannot be empty.',
    );
  }

  const visibleCount = visibleStart + visibleEnd;

  if (characters.length <= visibleCount) {
    return text;
  }

  const hiddenLength = characters.length - visibleCount;

  return (
    characters.slice(0, visibleStart).join('') +
    maskCharacter.repeat(hiddenLength) +
    (
      visibleEnd > 0
        ? characters.slice(-visibleEnd).join('')
        : ''
    )
  );
}

/* -------------------------------------------------------------------------- */
/* EXTRACTION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Extracts the first numeric sequence from text.
 */
export function extractNumber(
  value: StringInput,
): number | null {
  const match = (value ?? '').match(/-?\d+(?:\.\d+)?/u);

  if (!match) {
    return null;
  }

  const result = Number(match[0]);

  return Number.isFinite(result)
    ? result
    : null;
}

/**
 * Removes all whitespace.
 */
export function removeWhitespace(
  value: StringInput,
): string {
  return (value ?? '').replace(/\s+/gu, '');
}

/**
 * Removes HTML-like tags from a string.
 *
 * This is not an HTML sanitizer. Use a vetted sanitizer
 * before rendering untrusted HTML.
 */
export function stripTags(
  value: StringInput,
): string {
  return (value ?? '').replace(/<[^>]*>/gu, '');
}

/**
 * Counts Unicode code points.
 */
export function characterCount(
  value: StringInput,
): number {
  return Array.from(value ?? '').length;
}

/**
 * Counts whitespace-separated words.
 */
export function wordCount(
  value: StringInput,
): number {
  const text = normalizeWhitespace(value);

  return text
    ? text.split(' ').length
    : 0;
}

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
