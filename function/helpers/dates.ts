/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/helpers/dates.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Centralized date and time utility functions.
 *
 * Standards:
 *   - Native JavaScript APIs only.
 *   - No mutation of input Date objects.
 *   - Explicit invalid-date handling.
 *   - Locale-aware formatting.
 *   - Indian timezone defaults.
 *   - No assumptions about admission eligibility rules.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type DateInput = Date | string | number;

export type DateUnit =
  | 'day'
  | 'week'
  | 'month'
  | 'year';

export interface DateRange {
  start: DateInput;
  end: DateInput;
}

export interface DateDifference {
  days: number;
  weeks: number;
  months: number;
  years: number;
}

export interface DateFormatOptions {
  locale?: string;
  timeZone?: string;
  dateStyle?: Intl.DateTimeFormatOptions['dateStyle'];
  timeStyle?: Intl.DateTimeFormatOptions['timeStyle'];
}

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

export const DATE_CONSTANTS = {
  DEFAULT_LOCALE: 'en-IN',
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  DEFAULT_DATE_FORMAT: 'dd MMM yyyy',
  DEFAULT_DATE_TIME_FORMAT: 'dd MMM yyyy, hh:mm a',
  MILLISECONDS_PER_SECOND: 1_000,
  MILLISECONDS_PER_MINUTE: 60_000,
  MILLISECONDS_PER_HOUR: 3_600_000,
  MILLISECONDS_PER_DAY: 86_400_000,
} as const;

/* -------------------------------------------------------------------------- */
/* INTERNAL HELPERS                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Converts supported input into a valid Date.
 * Returns null when input is invalid.
 */
export function toValidDate(
  value: DateInput | null | undefined,
): Date | null {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return null;
  }

  const date = value instanceof Date
    ? new Date(value.getTime())
    : new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

/**
 * Converts a Date to UTC midnight.
 */
function toUtcMidnight(date: Date): number {
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
}

/**
 * Returns the number of days in a month.
 */
function daysInMonth(
  year: number,
  month: number,
): number {
  return new Date(
    Date.UTC(year, month + 1, 0),
  ).getUTCDate();
}

/**
 * Adds calendar months without overflowing the target month.
 */
function addMonthsClamped(
  date: Date,
  amount: number,
): Date {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const targetMonthDate = new Date(
    year,
    month + amount,
    1,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );

  const targetDay = Math.min(
    day,
    daysInMonth(
      targetMonthDate.getFullYear(),
      targetMonthDate.getMonth(),
    ),
  );

  targetMonthDate.setDate(targetDay);

  return targetMonthDate;
}

/* -------------------------------------------------------------------------- */
/* VALIDATION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Checks whether a date input represents a valid date.
 */
export function isValidDate(
  value: unknown,
): value is DateInput {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    !(value instanceof Date)
  ) {
    return false;
  }

  if (value === '') {
    return false;
  }

  return toValidDate(value) !== null;
}

/**
 * Checks whether a date input is empty or invalid.
 */
export function isInvalidDate(
  value: DateInput | null | undefined,
): boolean {
  return toValidDate(value) === null;
}

/**
 * Returns a valid Date or throws a RangeError.
 */
export function requireValidDate(
  value: DateInput,
): Date {
  const date = toValidDate(value);

  if (!date) {
    throw new RangeError('Invalid date input.');
  }

  return date;
}

/* -------------------------------------------------------------------------- */
/* FORMATTING                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Formats a date using Intl.DateTimeFormat.
 */
export function formatDate(
  value: DateInput | null | undefined,
  options: DateFormatOptions = {},
): string {
  const date = toValidDate(value);

  if (!date) {
    return '';
  }

  const {
    locale = DATE_CONSTANTS.DEFAULT_LOCALE,
    timeZone = DATE_CONSTANTS.DEFAULT_TIMEZONE,
    dateStyle = 'medium',
  } = options;

  return new Intl.DateTimeFormat(locale, {
    dateStyle,
    timeZone,
  }).format(date);
}

/**
 * Formats date and time.
 */
export function formatDateTime(
  value: DateInput | null | undefined,
  options: DateFormatOptions = {},
): string {
  const date = toValidDate(value);

  if (!date) {
    return '';
  }

  const {
    locale = DATE_CONSTANTS.DEFAULT_LOCALE,
    timeZone = DATE_CONSTANTS.DEFAULT_TIMEZONE,
    dateStyle = 'medium',
    timeStyle = 'short',
  } = options;

  return new Intl.DateTimeFormat(locale, {
    dateStyle,
    timeStyle,
    timeZone,
  }).format(date);
}

/**
 * Formats time only.
 */
export function formatTime(
  value: DateInput | null | undefined,
  locale = DATE_CONSTANTS.DEFAULT_LOCALE,
  timeZone = DATE_CONSTANTS.DEFAULT_TIMEZONE,
): string {
  const date = toValidDate(value);

  if (!date) {
    return '';
  }

  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date);
}

/**
 * Returns an ISO 8601 timestamp.
 */
export function toISOString(
  value: DateInput | null | undefined,
): string | null {
  const date = toValidDate(value);

  return date ? date.toISOString() : null;
}

/**
 * Returns a UTC calendar date in YYYY-MM-DD format.
 */
export function toISODate(
  value: DateInput | null | undefined,
): string | null {
  const date = toValidDate(value);

  if (!date) {
    return null;
  }

  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/* -------------------------------------------------------------------------- */
/* DATE PARTS                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Returns local calendar date parts.
 */
export function getDateParts(
  value: DateInput,
): DateParts {
  const date = requireValidDate(value);

  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

/**
 * Returns the year of a date.
 */
export function getYear(value: DateInput): number {
  return requireValidDate(value).getFullYear();
}

/**
 * Returns the month, from 1 to 12.
 */
export function getMonth(value: DateInput): number {
  return requireValidDate(value).getMonth() + 1;
}

/**
 * Returns the day of the month.
 */
export function getDay(value: DateInput): number {
  return requireValidDate(value).getDate();
}

/**
 * Returns the weekday, from 0 (Sunday) to 6 (Saturday).
 */
export function getDayOfWeek(value: DateInput): number {
  return requireValidDate(value).getDay();
}

/* -------------------------------------------------------------------------- */
/* DATE COMPARISON                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Checks whether two dates represent the same calendar day
 * in the specified timezone.
 */
export function isSameDay(
  first: DateInput,
  second: DateInput,
  timeZone = DATE_CONSTANTS.DEFAULT_TIMEZONE,
): boolean {
  const firstDate = requireValidDate(first);
  const secondDate = requireValidDate(second);

  const formatter = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  });

  return formatter.format(firstDate) === formatter.format(secondDate);
}

/**
 * Checks whether the first date is before the second date.
 */
export function isBefore(
  first: DateInput,
  second: DateInput,
): boolean {
  return requireValidDate(first).getTime() <
    requireValidDate(second).getTime();
}

/**
 * Checks whether the first date is after the second date.
 */
export function isAfter(
  first: DateInput,
  second: DateInput,
): boolean {
  return requireValidDate(first).getTime() >
    requireValidDate(second).getTime();
}

/**
 * Checks whether a date falls within a range.
 */
export function isWithinRange(
  value: DateInput,
  range: DateRange,
  inclusive = true,
): boolean {
  const timestamp = requireValidDate(value).getTime();
  const start = requireValidDate(range.start).getTime();
  const end = requireValidDate(range.end).getTime();

  if (start > end) {
    throw new RangeError(
      'Range start must not be after range end.',
    );
  }

  return inclusive
    ? timestamp >= start && timestamp <= end
    : timestamp > start && timestamp < end;
}

/**
 * Checks whether a date is today in the specified timezone.
 */
export function isToday(
  value: DateInput,
  now: DateInput = new Date(),
  timeZone = DATE_CONSTANTS.DEFAULT_TIMEZONE,
): boolean {
  return isSameDay(value, now, timeZone);
}

/**
 * Checks whether a date is in the past.
 */
export function isPast(
  value: DateInput,
  now: DateInput = new Date(),
): boolean {
  return isBefore(value, now);
}

/**
 * Checks whether a date is in the future.
 */
export function isFuture(
  value: DateInput,
  now: DateInput = new Date(),
): boolean {
  return isAfter(value, now);
}

/* -------------------------------------------------------------------------- */
/* DATE ARITHMETIC                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Adds a specified number of calendar days.
 */
export function addDays(
  value: DateInput,
  amount: number,
): Date {
  if (!Number.isInteger(amount)) {
    throw new RangeError('Day amount must be an integer.');
  }

  const date = requireValidDate(value);

  date.setDate(date.getDate() + amount);

  return date;
}

/**
 * Adds a specified number of weeks.
 */
export function addWeeks(
  value: DateInput,
  amount: number,
): Date {
  if (!Number.isInteger(amount)) {
    throw new RangeError('Week amount must be an integer.');
  }

  return addDays(value, amount * 7);
}

/**
 * Adds calendar months with month-end clamping.
 */
export function addMonths(
  value: DateInput,
  amount: number,
): Date {
  if (!Number.isInteger(amount)) {
    throw new RangeError('Month amount must be an integer.');
  }

  return addMonthsClamped(
    requireValidDate(value),
    amount,
  );
}

/**
 * Adds calendar years with month-end clamping.
 */
export function addYears(
  value: DateInput,
  amount: number,
): Date {
  if (!Number.isInteger(amount)) {
    throw new RangeError('Year amount must be an integer.');
  }

  return addMonths(value, amount * 12);
}

/**
 * Adds a supported calendar unit.
 */
export function addDateUnit(
  value: DateInput,
  amount: number,
  unit: DateUnit,
): Date {
  switch (unit) {
    case 'day':
      return addDays(value, amount);

    case 'week':
      return addWeeks(value, amount);

    case 'month':
      return addMonths(value, amount);

    case 'year':
      return addYears(value, amount);

    default: {
      const exhaustiveCheck: never = unit;
      throw new Error(`Unsupported date unit: ${exhaustiveCheck}`);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* START AND END OF PERIOD                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Returns the start of the local calendar day.
 */
export function startOfDay(value: DateInput): Date {
  const date = requireValidDate(value);

  date.setHours(0, 0, 0, 0);

  return date;
}

/**
 * Returns the end of the local calendar day.
 */
export function endOfDay(value: DateInput): Date {
  const date = requireValidDate(value);

  date.setHours(23, 59, 59, 999);

  return date;
}

/**
 * Returns the start of the local month.
 */
export function startOfMonth(value: DateInput): Date {
  const date = requireValidDate(value);

  date.setDate(1);
  date.setHours(0, 0, 0, 0);

  return date;
}

/**
 * Returns the end of the local month.
 */
export function endOfMonth(value: DateInput): Date {
  const date = requireValidDate(value);

  date.setMonth(date.getMonth() + 1, 0);
  date.setHours(23, 59, 59, 999);

  return date;
}

/**
 * Returns the start of the local year.
 */
export function startOfYear(value: DateInput): Date {
  const date = requireValidDate(value);

  date.setMonth(0, 1);
  date.setHours(0, 0, 0, 0);

  return date;
}

/**
 * Returns the end of the local year.
 */
export function endOfYear(value: DateInput): Date {
  const date = requireValidDate(value);

  date.setMonth(11, 31);
  date.setHours(23, 59, 59, 999);

  return date;
}

/* -------------------------------------------------------------------------- */
/* DIFFERENCES                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Returns the absolute difference in milliseconds.
 */
export function differenceInMilliseconds(
  first: DateInput,
  second: DateInput,
): number {
  return Math.abs(
    requireValidDate(first).getTime() -
    requireValidDate(second).getTime(),
  );
}

/**
 * Returns the absolute difference in whole days.
 *
 * Uses UTC calendar-day boundaries.
 */
export function differenceInDays(
  first: DateInput,
  second: DateInput,
): number {
  const firstDate = requireValidDate(first);
  const secondDate = requireValidDate(second);

  return Math.abs(
    Math.round(
      (
        toUtcMidnight(firstDate) -
        toUtcMidnight(secondDate)
      ) / DATE_CONSTANTS.MILLISECONDS_PER_DAY,
    ),
  );
}

/**
 * Returns the number of whole elapsed hours.
 */
export function differenceInHours(
  first: DateInput,
  second: DateInput,
): number {
  return Math.floor(
    differenceInMilliseconds(first, second) /
    DATE_CONSTANTS.MILLISECONDS_PER_HOUR,
  );
}

/**
 * Returns the number of whole elapsed minutes.
 */
export function differenceInMinutes(
  first: DateInput,
  second: DateInput,
): number {
  return Math.floor(
    differenceInMilliseconds(first, second) /
    DATE_CONSTANTS.MILLISECONDS_PER_MINUTE,
  );
}

/**
 * Calculates completed age in years.
 *
 * Uses local calendar dates.
 */
export function calculateAge(
  birthDate: DateInput,
  referenceDate: DateInput = new Date(),
): number {
  const birth = requireValidDate(birthDate);
  const reference = requireValidDate(referenceDate);

  if (birth.getTime() > reference.getTime()) {
    throw new RangeError(
      'Birth date cannot be in the future.',
    );
  }

  let age =
    reference.getFullYear() - birth.getFullYear();

  const hasBirthdayOccurred =
    reference.getMonth() > birth.getMonth() ||
    (
      reference.getMonth() === birth.getMonth() &&
      reference.getDate() >= birth.getDate()
    );

  if (!hasBirthdayOccurred) {
    age -= 1;
  }

  return age;
}

/* -------------------------------------------------------------------------- */
/* DATE RANGE HELPERS                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Returns every calendar day in a range.
 *
 * The start and end dates are inclusive.
 */
export function eachDayOfRange(
  start: DateInput,
  end: DateInput,
): Date[] {
  const startDate = startOfDay(start);
  const endDate = startOfDay(end);

  if (startDate > endDate) {
    throw new RangeError(
      'Range start must not be after range end.',
    );
  }

  const result: Date[] = [];
  const current = new Date(startDate);

  while (current <= endDate) {
    result.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }

  return result;
}

/**
 * Returns whether two ranges overlap.
 */
export function doRangesOverlap(
  first: DateRange,
  second: DateRange,
): boolean {
  const firstStart = requireValidDate(first.start).getTime();
  const firstEnd = requireValidDate(first.end).getTime();
  const secondStart = requireValidDate(second.start).getTime();
  const secondEnd = requireValidDate(second.end).getTime();

  if (firstStart > firstEnd || secondStart > secondEnd) {
    throw new RangeError(
      'Each range must have its start before or equal to its end.',
    );
  }

  return firstStart <= secondEnd &&
    secondStart <= firstEnd;
}

/* -------------------------------------------------------------------------- */
/* DEADLINE HELPERS                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Returns whether a deadline has passed.
 *
 * The comparison uses the exact timestamp.
 */
export function isDeadlinePassed(
  deadline: DateInput,
  now: DateInput = new Date(),
): boolean {
  return requireValidDate(deadline).getTime() <
    requireValidDate(now).getTime();
}

/**
 * Returns whole calendar days remaining until a deadline.
 *
 * Negative values indicate the deadline is in the past.
 */
export function getDaysUntil(
  deadline: DateInput,
  now: DateInput = new Date(),
): number {
  const deadlineDate = requireValidDate(deadline);
  const nowDate = requireValidDate(now);

  const difference =
    toUtcMidnight(deadlineDate) -
    toUtcMidnight(nowDate);

  return Math.round(
    difference / DATE_CONSTANTS.MILLISECONDS_PER_DAY,
  );
}

/* -------------------------------------------------------------------------- */
/* TIMEZONE UTILITIES                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Returns the current date and time formatted in a timezone.
 */
export function getCurrentDateTime(
  timeZone = DATE_CONSTANTS.DEFAULT_TIMEZONE,
  locale = DATE_CONSTANTS.DEFAULT_LOCALE,
): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
    timeStyle: 'long',
    timeZone,
  }).format(new Date());
}

/**
 * Checks whether a timezone identifier is supported.
 */
export function isValidTimeZone(
  timeZone: string,
): boolean {
  try {
    new Intl.DateTimeFormat('en-US', {
      timeZone,
    });

    return true;
  } catch {
    return false;
  }
}

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
