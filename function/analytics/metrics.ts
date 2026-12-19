/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/analytics/metrics.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Standardized business and operational KPI calculations.
 *
 * Domains:
 *   - Admissions
 *   - Applications
 *   - Students
 *   - Recruitment
 *   - Payments
 *   - Platform operations
 *
 * Dependencies:
 *   ./aggregation
 *
 * Design:
 *   - Pure TypeScript functions.
 *   - No database or network dependencies.
 *   - No mutation of input records.
 *   - Safe handling of invalid and empty datasets.
 * =============================================================================
 */

import {
  average,
  calculateRate,
  countBy,
  countWhere,
  percentageChange,
  sum,
  summarize,
  type NumericValue,
  type RateResult,
} from './aggregation';

/* =============================================================================
 * TYPES
 * =============================================================================
 */

export interface MetricRecord {
  id?: string | number;
  status?: string | null;
  createdAt?: Date | string | number | null;
  updatedAt?: Date | string | number | null;
  amount?: number | null;
  [key: string]: unknown;
}

export interface MetricValue {
  value: number;
  label: string;
  unit?: string;
}

export interface MetricComparison {
  current: number;
  previous: number;
  change: number;
  percentageChange: number | null;
}

export interface DashboardMetrics {
  total: number;
  completed: number;
  pending: number;
  rejected: number;
  completionRate: number;
  rejectionRate: number;
}

export interface RevenueMetrics {
  totalRevenue: number;
  averageTransaction: number;
  transactionCount: number;
  highestTransaction: number | null;
  lowestTransaction: number | null;
}

export interface ApplicationMetricOptions<T> {
  isCompleted?: (record: T) => boolean;
  isPending?: (record: T) => boolean;
  isRejected?: (record: T) => boolean;
}

export interface RevenueMetricOptions<T> {
  amountSelector: (record: T) => NumericValue;
  isSuccessful?: (record: T) => boolean;
}

/* =============================================================================
 * CONSTANTS
 * =============================================================================
 */

export const METRIC_CONSTANTS = Object.freeze({
  DEFAULT_COMPLETED_STATUSES: [
    'approved',
    'completed',
    'verified',
  ] as readonly string[],

  DEFAULT_PENDING_STATUSES: [
    'pending',
    'submitted',
    'under_review',
    'processing',
  ] as readonly string[],

  DEFAULT_REJECTED_STATUSES: [
    'rejected',
    'declined',
  ] as readonly string[],

  DEFAULT_PRECISION: 2,
});

/* =============================================================================
 * INTERNAL HELPERS
 * =============================================================================
 */

function isFiniteMetric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeStatus(value: unknown): string {
  return typeof value === 'string'
    ? value.trim().toLowerCase()
    : '';
}

function roundMetric(
  value: number,
  precision = METRIC_CONSTANTS.DEFAULT_PRECISION,
): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const digits = Math.min(10, Math.max(0, Math.trunc(precision)));
  const factor = 10 ** digits;

  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function resolveStatusPredicate<T extends MetricRecord>(
  statuses: readonly string[],
): (record: T) => boolean {
  const normalized = new Set(statuses.map(normalizeStatus));

  return (record) => normalized.has(normalizeStatus(record.status));
}

/* =============================================================================
 * GENERAL METRICS
 * =============================================================================
 */

/**
 * Total number of records.
 */
export function totalRecords<T>(
  records: readonly T[],
): number {
  return records.length;
}

/**
 * Count records by status.
 */
export function statusCounts<T extends MetricRecord>(
  records: readonly T[],
): Record<string, number> {
  return countBy(records, (record) => normalizeStatus(record.status) || 'unknown');
}

/**
 * Count records matching a predicate.
 */
export function countMatching<T>(
  records: readonly T[],
  predicate: (record: T, index: number) => boolean,
): number {
  return countWhere(records, predicate);
}

/**
 * Calculate the average of selected numeric values.
 */
export function averageMetric<T>(
  records: readonly T[],
  selector: (record: T) => NumericValue,
): number | null {
  return average(records.map(selector));
}

/**
 * Calculate the total of selected numeric values.
 */
export function totalMetric<T>(
  records: readonly T[],
  selector: (record: T) => NumericValue,
): number {
  return sum(records.map(selector));
}

/* =============================================================================
 * APPLICATION METRICS
 * =============================================================================
 */

/**
 * Calculate application dashboard metrics.
 *
 * Defaults:
 *   Completed: approved, completed, verified
 *   Pending: pending, submitted, under_review, processing
 *   Rejected: rejected, declined
 *
 * Custom predicates can override these defaults.
 */
export function applicationMetrics<T extends MetricRecord>(
  records: readonly T[],
  options: ApplicationMetricOptions<T> = {},
): DashboardMetrics {
  const completedPredicate =
    options.isCompleted ??
    resolveStatusPredicate<T>(METRIC_CONSTANTS.DEFAULT_COMPLETED_STATUSES);

  const pendingPredicate =
    options.isPending ??
    resolveStatusPredicate<T>(METRIC_CONSTANTS.DEFAULT_PENDING_STATUSES);

  const rejectedPredicate =
    options.isRejected ??
    resolveStatusPredicate<T>(METRIC_CONSTANTS.DEFAULT_REJECTED_STATUSES);

  const completed = countWhere(records, completedPredicate);
  const pending = countWhere(records, pendingPredicate);
  const rejected = countWhere(records, rejectedPredicate);
  const total = records.length;

  return {
    total,
    completed,
    pending,
    rejected,
    completionRate: calculateRate(completed, total).percentage,
    rejectionRate: calculateRate(rejected, total).percentage,
  };
}

/**
 * Calculate application approval rate.
 */
export function approvalRate(
  approved: number,
  totalApplications: number,
): RateResult {
  return calculateRate(approved, totalApplications);
}

/**
 * Calculate application submission rate.
 */
export function submissionRate(
  submitted: number,
  started: number,
): RateResult {
  return calculateRate(submitted, started);
}

/* =============================================================================
 * ADMISSION METRICS
 * =============================================================================
 */

/**
 * Calculate admission conversion rate.
 */
export function admissionConversionRate(
  admittedStudents: number,
  eligibleApplicants: number,
): RateResult {
  return calculateRate(admittedStudents, eligibleApplicants);
}

/**
 * Calculate seat utilization.
 */
export function seatUtilization(
  occupiedSeats: number,
  availableSeats: number,
): RateResult {
  return calculateRate(occupiedSeats, availableSeats);
}

/**
 * Calculate vacancy rate.
 */
export function seatVacancyRate(
  vacantSeats: number,
  availableSeats: number,
): RateResult {
  return calculateRate(vacantSeats, availableSeats);
}

/**
 * Calculate average admission score.
 */
export function averageAdmissionScore(
  scores: readonly NumericValue[],
): number | null {
  return average(scores);
}

/* =============================================================================
 * STUDENT METRICS
 * =============================================================================
 */

/**
 * Calculate active student percentage.
 */
export function studentActivityRate(
  activeStudents: number,
  totalStudents: number,
): RateResult {
  return calculateRate(activeStudents, totalStudents);
}

/**
 * Calculate course completion rate.
 */
export function courseCompletionRate(
  completedCourses: number,
  enrolledCourses: number,
): RateResult {
  return calculateRate(completedCourses, enrolledCourses);
}

/**
 * Calculate average student score.
 */
export function studentPerformanceAverage(
  scores: readonly NumericValue[],
): number | null {
  return average(scores);
}

/* =============================================================================
 * RECRUITMENT AND CAREER METRICS
 * =============================================================================
 */

/**
 * Calculate candidate placement rate.
 */
export function placementRate(
  placedCandidates: number,
  eligibleCandidates: number,
): RateResult {
  return calculateRate(placedCandidates, eligibleCandidates);
}

/**
 * Calculate interview conversion rate.
 */
export function interviewConversionRate(
  successfulInterviews: number,
  totalInterviews: number,
): RateResult {
  return calculateRate(successfulInterviews, totalInterviews);
}

/**
 * Calculate job application conversion rate.
 */
export function jobApplicationConversionRate(
  successfulApplications: number,
  totalApplications: number,
): RateResult {
  return calculateRate(successfulApplications, totalApplications);
}

/* =============================================================================
 * PAYMENT AND REVENUE METRICS
 * =============================================================================
 */

/**
 * Calculate payment and revenue metrics.
 *
 * Only records accepted by isSuccessful contribute to revenue.
 * If no predicate is supplied, all records are included.
 */
export function revenueMetrics<T>(
  records: readonly T[],
  options: RevenueMetricOptions<T>,
): RevenueMetrics {
  const successfulRecords = options.isSuccessful
    ? records.filter(options.isSuccessful)
    : [...records];

  const amounts = successfulRecords
    .map(options.amountSelector)
    .filter(isFiniteMetric);

  const summary = summarize(amounts);

  return {
    totalRevenue: roundMetric(summary.sum),
    averageTransaction: roundMetric(summary.average),
    transactionCount: summary.count,
    highestTransaction: summary.maximum,
    lowestTransaction: summary.minimum,
  };
}

/**
 * Calculate payment success rate.
 */
export function paymentSuccessRate(
  successfulPayments: number,
  totalPayments: number,
): RateResult {
  return calculateRate(successfulPayments, totalPayments);
}

/**
 * Calculate payment failure rate.
 */
export function paymentFailureRate(
  failedPayments: number,
  totalPayments: number,
): RateResult {
  return calculateRate(failedPayments, totalPayments);
}

/**
 * Calculate average transaction value.
 */
export function averageTransactionValue(
  amounts: readonly NumericValue[],
): number | null {
  return average(amounts);
}

/* =============================================================================
 * GROWTH METRICS
 * =============================================================================
 */

/**
 * Calculate record growth between two periods.
 */
export function recordGrowth(
  currentPeriod: number,
  previousPeriod: number,
): MetricComparison {
  const current = isFiniteMetric(currentPeriod) ? currentPeriod : 0;
  const previous = isFiniteMetric(previousPeriod) ? previousPeriod : 0;

  return {
    current,
    previous,
    change: current - previous,
    percentageChange: percentageChange(current, previous),
  };
}

/**
 * Calculate revenue growth between two periods.
 */
export function revenueGrowth(
  currentRevenue: number,
  previousRevenue: number,
): MetricComparison {
  return recordGrowth(currentRevenue, previousRevenue);
}

/**
 * Calculate student enrollment growth.
 */
export function enrollmentGrowth(
  currentEnrollments: number,
  previousEnrollments: number,
): MetricComparison {
  return recordGrowth(currentEnrollments, previousEnrollments);
}

/* =============================================================================
 * PLATFORM OPERATIONS
 * =============================================================================
 */

/**
 * Calculate document verification rate.
 */
export function documentVerificationRate(
  verifiedDocuments: number,
  submittedDocuments: number,
): RateResult {
  return calculateRate(verifiedDocuments, submittedDocuments);
}

/**
 * Calculate support resolution rate.
 */
export function supportResolutionRate(
  resolvedTickets: number,
  totalTickets: number,
): RateResult {
  return calculateRate(resolvedTickets, totalTickets);
}

/**
 * Calculate workflow completion rate.
 */
export function workflowCompletionRate(
  completedWorkflows: number,
  totalWorkflows: number,
): RateResult {
  return calculateRate(completedWorkflows, totalWorkflows);
}

/**
 * Calculate average processing time in milliseconds.
 */
export function averageProcessingTime(
  durations: readonly NumericValue[],
): number | null {
  const validDurations = durations.filter(
    (duration): duration is number =>
      isFiniteMetric(duration) && duration >= 0,
  );

  return average(validDurations);
}

/* =============================================================================
 * DASHBOARD SUMMARY
 * =============================================================================
 */

/**
 * Build a simple dashboard summary.
 */
export function buildDashboardSummary<T extends MetricRecord>(
  records: readonly T[],
  options: ApplicationMetricOptions<T> = {},
): DashboardMetrics {
  return applicationMetrics(records, options);
}

/* =============================================================================
 * EXPORT COLLECTION
 * =============================================================================
 */

export const metrics = Object.freeze({
  totalRecords,
  statusCounts,
  countMatching,
  averageMetric,
  totalMetric,

  applicationMetrics,
  approvalRate,
  submissionRate,

  admissionConversionRate,
  seatUtilization,
  seatVacancyRate,
  averageAdmissionScore,

  studentActivityRate,
  courseCompletionRate,
  studentPerformanceAverage,

  placementRate,
  interviewConversionRate,
  jobApplicationConversionRate,

  revenueMetrics,
  paymentSuccessRate,
  paymentFailureRate,
  averageTransactionValue,

  recordGrowth,
  revenueGrowth,
  enrollmentGrowth,

  documentVerificationRate,
  supportResolutionRate,
  workflowCompletionRate,
  averageProcessingTime,

  buildDashboardSummary,
});

export default metrics;
