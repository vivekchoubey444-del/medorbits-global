/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/helpers/index.ts
 * Version: 1.1.0
 *
 * Purpose:
 *   Central export entry point for reusable helper utilities.
 *
 * Guidelines:
 *   - Use explicit named exports.
 *   - Avoid duplicate export names.
 *   - Keep helpers independent of UI components.
 *   - Export only implemented modules.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* ARRAY HELPERS                                                              */
/* -------------------------------------------------------------------------- */

export {
  isArray,
  toArray,
  hasItems,
  first,
  last,

  unique,
  uniqueBy,
  difference,
  intersection,
  union,

  findItem,
  findItemIndex,
  contains,
  everyItem,

  mapArray,
  filterArray,
  flatten,
  chunk,
  shuffle,

  sortNumbers,
  sortStrings,
  sortBy,

  groupBy,
  paginate,

  sum,
  average,
  min,
  max,
  countBy,

  areEqual,
  haveSameItems,

  insertAt,
  removeAt,
  replaceAt,
  moveItem,
} from './arrays';

export type {
  SortDirection,
  GroupedItem,
  ArrayPage,
} from './arrays';

/* -------------------------------------------------------------------------- */
/* DATE HELPERS                                                               */
/* -------------------------------------------------------------------------- */

export {
  DATE_CONSTANTS,

  toValidDate,
  isValidDate,
  isInvalidDate,
  requireValidDate,

  formatDate,
  formatDateTime,
  formatTime,
  toISOString,
  toISODate,

  getDateParts,
  getYear,
  getMonth,
  getDay,
  getDayOfWeek,

  isSameDay,
  isBefore,
  isAfter,
  isWithinRange,
  isToday,
  isPast,
  isFuture,

  addDays,
  addWeeks,
  addMonths,
  addYears,
  addDateUnit,

  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,

  differenceInMilliseconds,
  differenceInDays,
  differenceInHours,
  differenceInMinutes,

  calculateAge,
  eachDayOfRange,
  doRangesOverlap,

  isDeadlinePassed,
  getDaysUntil,

  getCurrentDateTime,
  isValidTimeZone,
} from './dates';

export type {
  DateInput,
  DateUnit,
  DateRange,
  DateDifference,
  DateFormatOptions,
  DateParts,
} from './dates';

/* -------------------------------------------------------------------------- */
/* OBJECT HELPERS                                                             */
/* -------------------------------------------------------------------------- */

export {
  isObject,
  isPlainObject,
  isEmptyObject,
  hasOwn,
  shallowClone,
  deepClone,
  mergeObjects,
  deepMerge,
  pick,
  omit,
  getKeys,
  getValues,
  getEntries,
  filterObject,
  removeUndefined,
  removeNullish,
  removeEmptyValues,
  getPath,
  setPath,
  mapObject,
  keyBy,
  groupObjectBy,
  shallowEqual,
  jsonEqual,
  normalizeObject,
  toPlainObject,
} from './objects';

export type {
  PlainObject,
  ObjectPath,
  ObjectPredicate,
} from './objects';

/* -------------------------------------------------------------------------- */
/* STRING HELPERS                                                             */
/* -------------------------------------------------------------------------- */

export {
  STRING_CONSTANTS,
  toString,
  trim,
  trimStart,
  trimEnd,
  isBlank,
  isNonEmptyString,
  defaultString,

  toLowerCase,
  toUpperCase,
  capitalize,
  toTitleCase,
  toSentenceCase,
  convertCase,

  normalizeText,
  normalizeWhitespace,
  trimPunctuation,
  removeDiacritics,
  normalizeSearchText,

  slugify,
  truncate,

  includesText,
  startsWithText,
  endsWithText,
  highlightMatches,

  isValidEmail,
  isValidHttpUrl,
  isNumericString,
  isAlphabetic,
  isAlphanumeric,
  isLengthBetween,

  toLabel,
  toKebabCase,
  toSnakeCase,
  toCamelCase,
  maskString,

  extractNumber,
  removeWhitespace,
  stripTags,
  characterCount,
  wordCount,
} from './strings';

export type {
  StringInput,
  LetterCase,
  SlugOptions,
  TruncateOptions,
  HighlightMatch,
} from './strings';

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
