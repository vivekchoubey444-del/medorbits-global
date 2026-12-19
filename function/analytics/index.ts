/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/analytics/index.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Central export point for analytics utilities.
 *
 * Modules:
 *   - aggregation.ts
 *
 * Usage:
 *   import {
 *     sum,
 *     average,
 *     conversionRate,
 *     statusDistribution,
 *   } from '@/function/analytics';
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* AGGREGATION FUNCTIONS                                                      */
/* -------------------------------------------------------------------------- */

export {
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

  AGGREGATION_CONSTANTS,
  aggregation,
} from './aggregation';

/* -------------------------------------------------------------------------- */
/* AGGREGATION TYPES                                                          */
/* -------------------------------------------------------------------------- */

export type {
  NumericValue,
  AnalyticsRecord,
  AggregationDirection,
  NumericSummary,
  DistributionItem,
  TimeSeriesPoint,
  RateResult,
  GroupedAggregation,
  AggregationOptions,
} from './aggregation';

/* -------------------------------------------------------------------------- */
/* DEFAULT EXPORT                                                             */
/* -------------------------------------------------------------------------- */

export { default } from './aggregation';
