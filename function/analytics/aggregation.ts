/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/analytics/aggregation.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Reusable aggregation utilities for platform analytics.
 *
 * Features:
 *   - Numeric aggregation.
 *   - Grouping and counting.
 *   - Status distribution.
 *   - Time-series aggregation.
 *   - Average, median and percentile.
 *   - Conversion and completion rates.
 *   - Min/max and summary statistics.
 *   - Safe handling of invalid numeric values.
 *
 * Notes:
 *   - Pure functions; no database or API dependencies.
 *   - Input records are never mutated.
 *   - All date-based grouping uses the supplied Date values.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type NumericValue = number | null | undefined;

export type AnalyticsRecord = Record<string, unknown>;

export type AggregationDirection = 'asc' | 'desc';

export interface NumericSummary {
  count: number;
  sum: number;
  average: number;
  minimum: number | null;
  maximum: number | null;
  median: number | null;
}

export interface DistributionItem {
  key: string;
  count: number;
  percentage: number;
}

export interface TimeSeriesPoint {
  period: string;
  count: number;
  value: number;
}

export interface RateResult {
  numerator: number;
  denominator: number;
  rate: number;
  percentage: number;
}

export interface GroupedAggregation<T> {
  key: string;
  count: number;
  records: T[];
}

export interface AggregationOptions {
  includeEmpty?: boolean;
  precision?: number;
}

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

export const AGGREGATION_CONSTANTS = Object.freeze({
  DEFAULT_PRECISION: 2,
  MIN_PRECISION: 0,
  MAX_PRECISION: 10,
  EMPTY_VALUE: 0,
});

/* -------------------------------------------------------------------------- */
/* INTERNAL HELPERS                                                           */
/* -------------------------------------------------------------------------- */

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizePrecision(precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION): number {
  if (!Number.isInteger(precision)) {
    return AGGREGATION_CONSTANTS.DEFAULT_PRECISION;
  }

  return Math.min(
    AGGREGATION_CONSTANTS.MAX_PRECISION,
    Math.max(AGGREGATION_CONSTANTS.MIN_PRECISION, precision),
  );
}

function round(value: number, precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION): number {
  const digits = normalizePrecision(precision);
  const factor = 10 ** digits;

  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function normalizeKey(value: unknown): string {
  if (value === null || value === undefined) {
    return 'unknown';
  }

  if (typeof value === 'string') {
    return value.trim() || 'unknown';
  }

  return String(value);
}

function getValidNumbers(values: readonly NumericValue[]): number[] {
  return values.filter(isFiniteNumber);
}

/* -------------------------------------------------------------------------- */
/* BASIC AGGREGATION                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Calculate the sum of finite numeric values.
 */
export function sum(values: readonly NumericValue[]): number {
  return getValidNumbers(values).reduce(
    (total, value) => total + value,
    0,
  );
}

/**
 * Calculate the arithmetic mean.
 */
export function average(values: readonly NumericValue[]): number | null {
  const numbers = getValidNumbers(values);

  if (numbers.length === 0) {
    return null;
  }

  return sum(numbers) / numbers.length;
}

/**
 * Calculate the minimum value.
 */
export function minimum(values: readonly NumericValue[]): number | null {
  const numbers = getValidNumbers(values);

  if (numbers.length === 0) {
    return null;
  }

  return Math.min(...numbers);
}

/**
 * Calculate the maximum value.
 */
export function maximum(values: readonly NumericValue[]): number | null {
  const numbers = getValidNumbers(values);

  if (numbers.length === 0) {
    return null;
  }

  return Math.max(...numbers);
}

/**
 * Calculate the median.
 */
export function median(values: readonly NumericValue[]): number | null {
  const numbers = getValidNumbers(values).sort((a, b) => a - b);

  if (numbers.length === 0) {
    return null;
  }

  const middle = Math.floor(numbers.length / 2);

  if (numbers.length % 2 === 0) {
    return (numbers[middle - 1] + numbers[middle]) / 2;
  }

  return numbers[middle];
}

/**
 * Calculate a percentile using linear interpolation.
 *
 * percentile must be between 0 and 100.
 */
export function percentile(
  values: readonly NumericValue[],
  percentileValue: number,
): number | null {
  if (
    !Number.isFinite(percentileValue) ||
    percentileValue < 0 ||
    percentileValue > 100
  ) {
    return null;
  }

  const numbers = getValidNumbers(values).sort((a, b) => a - b);

  if (numbers.length === 0) {
    return null;
  }

  const position = (percentileValue / 100) * (numbers.length - 1);
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);

  if (lowerIndex === upperIndex) {
    return numbers[lowerIndex];
  }

  const fraction = position - lowerIndex;

  return (
    numbers[lowerIndex] +
    (numbers[upperIndex] - numbers[lowerIndex]) * fraction
  );
}

/* -------------------------------------------------------------------------- */
/* NUMERIC SUMMARY                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Generate a complete numeric summary.
 */
export function summarize(
  values: readonly NumericValue[],
  precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION,
): NumericSummary {
  const numbers = getValidNumbers(values);

  if (numbers.length === 0) {
    return {
      count: 0,
      sum: 0,
      average: 0,
      minimum: null,
      maximum: null,
      median: null,
    };
  }

  return {
    count: numbers.length,
    sum: round(sum(numbers), precision),
    average: round(average(numbers) ?? 0, precision),
    minimum: minimum(numbers),
    maximum: maximum(numbers),
    median: median(numbers),
  };
}

/* -------------------------------------------------------------------------- */
/* COUNTING                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Count records matching a selector.
 */
export function countBy<T>(
  records: readonly T[],
  selector: (record: T) => unknown,
): Record<string, number> {
  const result: Record<string, number> = Object.create(null);

  for (const record of records) {
    const key = normalizeKey(selector(record));
    result[key] = (result[key] ?? 0) + 1;
  }

  return result;
}

/**
 * Count records matching a predicate.
 */
export function countWhere<T>(
  records: readonly T[],
  predicate: (record: T, index: number) => boolean,
): number {
  return records.reduce(
    (count, record, index) => count + (predicate(record, index) ? 1 : 0),
    0,
  );
}

/* -------------------------------------------------------------------------- */
/* GROUPING                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Group records by a selected key.
 */
export function groupBy<T>(
  records: readonly T[],
  selector: (record: T) => unknown,
): Record<string, T[]> {
  const result: Record<string, T[]> = Object.create(null);

  for (const record of records) {
    const key = normalizeKey(selector(record));

    if (!result[key]) {
      result[key] = [];
    }

    result[key].push(record);
  }

  return result;
}

/**
 * Group records and return structured aggregation results.
 */
export function aggregateGroups<T>(
  records: readonly T[],
  selector: (record: T) => unknown,
): GroupedAggregation<T>[] {
  return Object.entries(groupBy(records, selector)).map(
    ([key, groupedRecords]) => ({
      key,
      count: groupedRecords.length,
      records: groupedRecords,
    }),
  );
}

/**
 * Aggregate numeric values by group.
 */
export function sumBy<T>(
  records: readonly T[],
  groupSelector: (record: T) => unknown,
  valueSelector: (record: T) => NumericValue,
): Record<string, number> {
  const groups = groupBy(records, groupSelector);
  const result: Record<string, number> = Object.create(null);

  for (const [key, groupedRecords] of Object.entries(groups)) {
    result[key] = sum(groupedRecords.map(valueSelector));
  }

  return result;
}

/**
 * Calculate averages by group.
 */
export function averageBy<T>(
  records: readonly T[],
  groupSelector: (record: T) => unknown,
  valueSelector: (record: T) => NumericValue,
): Record<string, number | null> {
  const groups = groupBy(records, groupSelector);
  const result: Record<string, number | null> = Object.create(null);

  for (const [key, groupedRecords] of Object.entries(groups)) {
    result[key] = average(groupedRecords.map(valueSelector));
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* DISTRIBUTION                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Calculate category distribution and percentage share.
 */
export function distributionBy<T>(
  records: readonly T[],
  selector: (record: T) => unknown,
  precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION,
): DistributionItem[] {
  const counts = countBy(records, selector);
  const total = records.length;

  return Object.entries(counts).map(([key, count]) => ({
    key,
    count,
    percentage: total === 0 ? 0 : round((count / total) * 100, precision),
  }));
}

/**
 * Calculate status distribution.
 */
export function statusDistribution<T>(
  records: readonly T[],
  statusSelector: (record: T) => unknown,
): DistributionItem[] {
  return distributionBy(records, statusSelector);
}

/* -------------------------------------------------------------------------- */
/* RATES                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Calculate a ratio and percentage.
 */
export function calculateRate(
  numerator: number,
  denominator: number,
  precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION,
): RateResult {
  const safeNumerator = isFiniteNumber(numerator) ? numerator : 0;
  const safeDenominator = isFiniteNumber(denominator) ? denominator : 0;

  const rate =
    safeDenominator === 0
      ? 0
      : safeNumerator / safeDenominator;

  return {
    numerator: safeNumerator,
    denominator: safeDenominator,
    rate: round(rate, precision),
    percentage: round(rate * 100, precision),
  };
}

/**
 * Calculate the percentage of records matching a predicate.
 */
export function percentageWhere<T>(
  records: readonly T[],
  predicate: (record: T, index: number) => boolean,
  precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION,
): number {
  if (records.length === 0) {
    return 0;
  }

  return round(
    (countWhere(records, predicate) / records.length) * 100,
    precision,
  );
}

/**
 * Calculate conversion rate between two stages.
 */
export function conversionRate(
  converted: number,
  eligible: number,
  precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION,
): RateResult {
  return calculateRate(converted, eligible, precision);
}

/* -------------------------------------------------------------------------- */
/* TIME-SERIES AGGREGATION                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Convert a valid date into a YYYY-MM-DD period key.
 */
export function toDailyPeriod(value: Date | string | number): string | null {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Convert a valid date into a YYYY-MM period key.
 */
export function toMonthlyPeriod(value: Date | string | number): string | null {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
  ].join('-');
}

/**
 * Count records by day.
 */
export function countByDay<T>(
  records: readonly T[],
  dateSelector: (record: T) => Date | string | number | null | undefined,
): Record<string, number> {
  const result: Record<string, number> = Object.create(null);

  for (const record of records) {
    const value = dateSelector(record);

    if (value === null || value === undefined) {
      continue;
    }

    const period = toDailyPeriod(value);

    if (period) {
      result[period] = (result[period] ?? 0) + 1;
    }
  }

  return result;
}

/**
 * Count records by month.
 */
export function countByMonth<T>(
  records: readonly T[],
  dateSelector: (record: T) => Date | string | number | null | undefined,
): Record<string, number> {
  const result: Record<string, number> = Object.create(null);

  for (const record of records) {
    const value = dateSelector(record);

    if (value === null || value === undefined) {
      continue;
    }

    const period = toMonthlyPeriod(value);

    if (period) {
      result[period] = (result[period] ?? 0) + 1;
    }
  }

  return result;
}

/**
 * Aggregate numeric values by day.
 */
export function sumByDay<T>(
  records: readonly T[],
  dateSelector: (record: T) => Date | string | number | null | undefined,
  valueSelector: (record: T) => NumericValue,
): Record<string, number> {
  const result: Record<string, number> = Object.create(null);

  for (const record of records) {
    const date = dateSelector(record);

    if (date === null || date === undefined) {
      continue;
    }

    const period = toDailyPeriod(date);

    if (!period) {
      continue;
    }

    const value = valueSelector(record);

    if (!isFiniteNumber(value)) {
      continue;
    }

    result[period] = (result[period] ?? 0) + value;
  }

  return result;
}

/**
 * Generate a sorted time-series from a count map.
 */
export function toTimeSeries(
  values: Readonly<Record<string, number>>,
): TimeSeriesPoint[] {
  return Object.entries(values)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, value]) => ({
      period,
      count: value,
      value,
    }));
}

/* -------------------------------------------------------------------------- */
/* DISTINCT AGGREGATION                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Count distinct selected values.
 */
export function distinctCount<T>(
  records: readonly T[],
  selector: (record: T) => unknown,
): number {
  const values = new Set(
    records.map((record) => normalizeKey(selector(record))),
  );

  return values.size;
}

/**
 * Return unique selected values.
 */
export function distinctValues<T>(
  records: readonly T[],
  selector: (record: T) => unknown,
): string[] {
  return Array.from(
    new Set(records.map((record) => normalizeKey(selector(record)))),
  );
}

/* -------------------------------------------------------------------------- */
/* COMPARISON                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Calculate absolute change.
 */
export function absoluteChange(
  current: number,
  previous: number,
): number {
  const currentValue = isFiniteNumber(current) ? current : 0;
  const previousValue = isFiniteNumber(previous) ? previous : 0;

  return currentValue - previousValue;
}

/**
 * Calculate percentage change against a previous period.
 *
 * Returns null when the previous value is zero.
 */
export function percentageChange(
  current: number,
  previous: number,
  precision = AGGREGATION_CONSTANTS.DEFAULT_PRECISION,
): number | null {
  if (!isFiniteNumber(current) || !isFiniteNumber(previous) || previous === 0) {
    return null;
  }

  return round(
    ((current - previous) / Math.abs(previous)) * 100,
    precision,
  );
}

/* -------------------------------------------------------------------------- */
/* SORTING                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Sort distribution items by count.
 */
export function sortDistribution(
  items: readonly DistributionItem[],
  direction: AggregationDirection = 'desc',
): DistributionItem[] {
  const multiplier = direction === 'asc' ? 1 : -1;

  return [...items].sort(
    (a, b) => multiplier * (a.count - b.count),
  );
}

/* -------------------------------------------------------------------------- */
/* EXPORTS                                                                    */
/* -------------------------------------------------------------------------- */

export const aggregation = Object.freeze({
  sum,
  average,
  minimum,
  maximum,
  median,
  percentile,
  summarize,
  countBy,
  countWhere,
  groupBy,
  aggregateGroups,
  sumBy,
  averageBy,
  distributionBy,
  statusDistribution,
  calculateRate,
  percentageWhere,
  conversionRate,
  toDailyPeriod,
  toMonthlyPeriod,
  countByDay,
  countByMonth,
  sumByDay,
  toTimeSeries,
  distinctCount,
  distinctValues,
  absoluteChange,
  percentageChange,
  sortDistribution,
});

export default aggregation;
