'use strict';

/**
 * MedOrbits Global -- Metrics Registry
 * File: /monitoring/metrics.js
 * Version: 3.2.2
 *
 * Features:
 * - Counter, gauge and histogram metrics.
 * - Label-based metric series.
 * - Prometheus exposition format.
 * - Request and application metric helpers.
 * - Default process metrics.
 * - Metric cardinality protection.
 * - In-memory snapshots and registry management.
 * - No external dependencies.
 */

import os from 'node:os';
import { getMonitoringConfig } from './config.js';

export const METRICS_VERSION = '3.2.2';

export const METRIC_TYPES = Object.freeze({
  COUNTER: 'counter',
  GAUGE: 'gauge',
  HISTOGRAM: 'histogram',
});

export const METRICS_DEFAULTS = Object.freeze({
  enabled: true,
  prefix: 'medorbits',
  collectDefaultMetrics: true,
  maxMetrics: 500,
  maxSeriesPerMetric: 1000,
  defaultBuckets: Object.freeze([
    0.005,
    0.01,
    0.025,
    0.05,
    0.1,
    0.25,
    0.5,
    1,
    2.5,
    5,
    10,
  ]),
  defaultLabels: Object.freeze({}),
});

const METRIC_NAME_PATTERN = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/;
const LABEL_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

const RESERVED_LABELS = new Set([
  '__name__',
]);

let registryInstance = null;

/**
 * Resolve monitoring metrics configuration.
 */
function resolveConfig(overrides = {}) {
  let configured = {};

  try {
    configured = getMonitoringConfig()?.metrics || {};
  } catch {
    configured = {};
  }

  const config = {
    ...METRICS_DEFAULTS,
    ...configured,
    ...overrides,
  };

  config.defaultBuckets = Array.isArray(config.defaultBuckets)
    ? [...config.defaultBuckets]
    : [...METRICS_DEFAULTS.defaultBuckets];

  config.defaultLabels = {
    ...METRICS_DEFAULTS.defaultLabels,
    ...(configured.defaultLabels || {}),
    ...(overrides.defaultLabels || {}),
  };

  return config;
}

/**
 * Validate a metric name.
 */
function validateMetricName(name) {
  if (
    typeof name !== 'string' ||
    !METRIC_NAME_PATTERN.test(name)
  ) {
    throw new TypeError(`Invalid metric name: ${name}`);
  }
}

/**
 * Validate a label name.
 */
function validateLabelName(name) {
  if (
    typeof name !== 'string' ||
    !LABEL_NAME_PATTERN.test(name) ||
    RESERVED_LABELS.has(name)
  ) {
    throw new TypeError(`Invalid metric label: ${name}`);
  }
}

/**
 * Validate a numeric metric value.
 */
function validateNumber(value, name = 'value') {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new TypeError(`${name} must be a finite number.`);
  }

  return number;
}

/**
 * Escape Prometheus label values.
 */
function escapeLabelValue(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/"/g, '\\"');
}

/**
 * Escape Prometheus HELP text.
 */
function escapeHelp(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n');
}

/**
 * Normalize and validate labels.
 */
function normalizeLabels(labels = {}) {
  if (
    labels === null ||
    typeof labels !== 'object' ||
    Array.isArray(labels)
  ) {
    throw new TypeError('Metric labels must be an object.');
  }

  const normalized = {};

  for (const [key, value] of Object.entries(labels)) {
    validateLabelName(key);

    if (
      value === null ||
      value === undefined ||
      typeof value === 'object' ||
      typeof value === 'function' ||
      typeof value === 'symbol'
    ) {
      throw new TypeError(`Invalid value for metric label: ${key}`);
    }

    normalized[key] = String(value);
  }

  return Object.fromEntries(
    Object.entries(normalized).sort(([a], [b]) =>
      a.localeCompare(b),
    ),
  );
}

/**
 * Produce a stable label key.
 */
function labelsKey(labels) {
  return JSON.stringify(labels);
}

/**
 * Format Prometheus labels.
 */
function formatLabels(labels = {}) {
  const entries = Object.entries(labels);

  if (!entries.length) {
    return '';
  }

  return `{${entries
    .map(([key, value]) =>
      `${key}="${escapeLabelValue(value)}"`,
    )
    .join(',')}}`;
}

/**
 * Format a Prometheus numeric value.
 */
function formatValue(value) {
  if (value === Infinity) return '+Inf';
  if (value === -Infinity) return '-Inf';
  if (Number.isNaN(value)) return 'NaN';

  return String(value);
}

/**
 * Base metric class.
 */
export class Metric {
  constructor(options = {}) {
    if (!options.name) {
      throw new TypeError('Metric name is required.');
    }

    validateMetricName(options.name);

    this.name = options.name;
    this.help = String(options.help || options.name);
    this.type = options.type;

    this.labelNames = Array.isArray(options.labelNames)
      ? [...new Set(options.labelNames)]
      : [];

    this.maxSeries = Number.isInteger(options.maxSeries)
      ? options.maxSeries
      : METRICS_DEFAULTS.maxSeriesPerMetric;

    if (this.maxSeries < 1) {
      throw new RangeError('maxSeries must be at least 1.');
    }

    for (const label of this.labelNames) {
      validateLabelName(label);
    }

    this.series = new Map();
  }

  /**
   * Validate labels against the declared label names.
   */
  validateLabels(labels = {}) {
    const normalized = normalizeLabels(labels);
    const supplied = Object.keys(normalized);

    for (const label of supplied) {
      if (!this.labelNames.includes(label)) {
        throw new TypeError(
          `Undeclared label "${label}" on metric "${this.name}".`,
        );
      }
    }

    for (const label of this.labelNames) {
      if (!Object.hasOwn(normalized, label)) {
        throw new TypeError(
          `Missing label "${label}" on metric "${this.name}".`,
        );
      }
    }

    return normalized;
  }

  /**
   * Retrieve or create a metric series.
   */
  getSeries(labels = {}) {
    const normalized = this.validateLabels(labels);
    const key = labelsKey(normalized);

    if (this.series.has(key)) {
      return this.series.get(key);
    }

    if (this.series.size >= this.maxSeries) {
      throw new RangeError(
        `Series limit reached for metric "${this.name}".`,
      );
    }

    const series = this.createSeries(normalized);

    this.series.set(key, series);

    return series;
  }

  /**
   * Implemented by concrete metric types.
   */
  createSeries() {
    throw new Error('createSeries() must be implemented.');
  }

  /**
   * Get a metric snapshot.
   */
  snapshot() {
    return {
      name: this.name,
      help: this.help,
      type: this.type,
      labelNames: [...this.labelNames],
      values: [...this.series.values()].map((series) => ({
        ...series,
        labels: { ...series.labels },
      })),
    };
  }

  reset() {
    this.series.clear();
  }
}

/**
 * Counter metric.
 *
 * Counters can only increase.
 */
export class Counter extends Metric {
  constructor(options = {}) {
    super({
      ...options,
      type: METRIC_TYPES.COUNTER,
    });
  }

  createSeries(labels) {
    return {
      labels,
      value: 0,
    };
  }

  inc(value = 1, labels = {}) {
    const amount = validateNumber(value);

    if (amount < 0) {
      throw new RangeError('Counter increments cannot be negative.');
    }

    const series = this.getSeries(labels);
    series.value += amount;

    return series.value;
  }

  get(labels = {}) {
    return this.getSeries(labels).value;
  }

  collect() {
    return [...this.series.values()].map((series) => ({
      ...series,
      labels: { ...series.labels },
    }));
  }
}

/**
 * Gauge metric.
 *
 * Gauges can increase, decrease or be assigned directly.
 */
export class Gauge extends Metric {
  constructor(options = {}) {
    super({
      ...options,
      type: METRIC_TYPES.GAUGE,
    });
  }

  createSeries(labels) {
    return {
      labels,
      value: 0,
    };
  }

  set(value, labels = {}) {
    const series = this.getSeries(labels);
    series.value = validateNumber(value);

    return series.value;
  }

  inc(value = 1, labels = {}) {
    const series = this.getSeries(labels);
    series.value += validateNumber(value);

    return series.value;
  }

  dec(value = 1, labels = {}) {
    const series = this.getSeries(labels);
    series.value -= validateNumber(value);

    return series.value;
  }

  get(labels = {}) {
    return this.getSeries(labels).value;
  }

  collect() {
    return [...this.series.values()].map((series) => ({
      ...series,
      labels: { ...series.labels },
    }));
  }
}

/**
 * Histogram metric.
 *
 * Observations are recorded against configured bucket boundaries.
 */
export class Histogram extends Metric {
  constructor(options = {}) {
    super({
      ...options,
      type: METRIC_TYPES.HISTOGRAM,
    });

    const buckets = options.buckets ||
      METRICS_DEFAULTS.defaultBuckets;

    if (!Array.isArray(buckets) || buckets.length === 0) {
      throw new TypeError(
        'Histogram buckets must be a non-empty array.',
      );
    }

    this.buckets = [...new Set(
      buckets.map((bucket) =>
        validateNumber(bucket, 'bucket'),
      ),
    )].sort((a, b) => a - b);

    if (this.buckets.some((bucket) => bucket < 0)) {
      throw new RangeError(
        'Histogram buckets cannot be negative.',
      );
    }
  }

  createSeries(labels) {
    return {
      labels,
      count: 0,
      sum: 0,
      bucketCounts: this.buckets.map(() => 0),
    };
  }

  observe(value, labels = {}) {
    const observation = validateNumber(value);

    if (observation < 0) {
      throw new RangeError(
        'Histogram observations cannot be negative.',
      );
    }

    const series = this.getSeries(labels);

    series.count += 1;
    series.sum += observation;

    for (let index = 0; index < this.buckets.length; index += 1) {
      if (observation <= this.buckets[index]) {
        series.bucketCounts[index] += 1;
      }
    }

    return series.count;
  }

  startTimer(labels = {}) {
    const start = process.hrtime.bigint();
    let stopped = false;

    return () => {
      if (stopped) {
        return null;
      }

      stopped = true;

      const elapsed = Number(
        process.hrtime.bigint() - start,
      ) / 1e9;

      this.observe(elapsed, labels);

      return elapsed;
    };
  }

  collect() {
    return [...this.series.values()].map((series) => ({
      labels: { ...series.labels },
      count: series.count,
      sum: series.sum,
      bucketCounts: [...series.bucketCounts],
    }));
  }
}

/**
 * Central metrics registry.
 */
export class MetricsRegistry {
  constructor(options = {}) {
    this.config = resolveConfig(options);
    this.metrics = new Map();
    this.createdAt = new Date().toISOString();

    this.defaultLabels = normalizeLabels(
      this.config.defaultLabels || {},
    );

    this.defaultMetricsRegistered = false;
  }

  get enabled() {
    return this.config.enabled !== false;
  }

  /**
   * Apply the configured prefix to a metric name.
   */
  resolveName(name) {
    validateMetricName(name);

    const prefix = String(this.config.prefix || '')
      .replace(/_+$/, '');

    if (!prefix || name.startsWith(`${prefix}_`)) {
      return name;
    }

    return `${prefix}_${name}`;
  }

  /**
   * Register a metric.
   */
  register(metric) {
    if (!(metric instanceof Metric)) {
      throw new TypeError(
        'Expected a Counter, Gauge or Histogram instance.',
      );
    }

    if (this.metrics.has(metric.name)) {
      throw new Error(
        `Metric "${metric.name}" is already registered.`,
      );
    }

    if (this.metrics.size >= this.config.maxMetrics) {
      throw new RangeError('Maximum metric count reached.');
    }

    metric.maxSeries = Math.min(
      metric.maxSeries,
      this.config.maxSeriesPerMetric,
    );

    this.metrics.set(metric.name, metric);

    return metric;
  }

  /**
   * Create and register a counter.
   */
  createCounter(options = {}) {
    return this.register(new Counter({
      ...options,
      name: this.resolveName(options.name),
      maxSeries:
        options.maxSeries || this.config.maxSeriesPerMetric,
    }));
  }

  /**
   * Create and register a gauge.
   */
  createGauge(options = {}) {
    return this.register(new Gauge({
      ...options,
      name: this.resolveName(options.name),
      maxSeries:
        options.maxSeries || this.config.maxSeriesPerMetric,
    }));
  }

  /**
   * Create and register a histogram.
   */
  createHistogram(options = {}) {
    return this.register(new Histogram({
      ...options,
      name: this.resolveName(options.name),
      buckets: options.buckets || this.config.defaultBuckets,
      maxSeries:
        options.maxSeries || this.config.maxSeriesPerMetric,
    }));
  }

  /**
   * Retrieve a metric by name.
   */
  get(name) {
    return this.metrics.get(name) || null;
  }

  /**
   * Remove a registered metric.
   */
  remove(name) {
    return this.metrics.delete(name);
  }

  /**
   * Clear all registered metrics.
   */
  clear() {
    this.metrics.clear();
    this.defaultMetricsRegistered = false;
  }

  /**
   * Merge registry-wide labels with series labels.
   */
  mergeLabels(labels = {}) {
    return {
      ...this.defaultLabels,
      ...labels,
    };
  }

  /**
   * Register standard application metrics.
   */
  registerDefaultMetrics() {
    if (this.defaultMetricsRegistered) {
      return this;
    }

    const defaults = [
      {
        name: 'process_uptime_seconds',
        help: 'Process uptime in seconds.',
        type: 'gauge',
      },
      {
        name: 'process_resident_memory_bytes',
        help: 'Resident memory size in bytes.',
        type: 'gauge',
      },
      {
        name: 'process_heap_used_bytes',
        help: 'Used JavaScript heap memory in bytes.',
        type: 'gauge',
      },
      {
        name: 'process_heap_total_bytes',
        help: 'Total JavaScript heap memory in bytes.',
        type: 'gauge',
      },
      {
        name: 'process_external_memory_bytes',
        help: 'External memory usage in bytes.',
        type: 'gauge',
      },
      {
        name: 'system_load_average_1m',
        help: 'System one-minute load average.',
        type: 'gauge',
      },
      {
        name: 'nodejs_active_handles',
        help: 'Number of active Node.js handles.',
        type: 'gauge',
      },
      {
        name: 'nodejs_active_requests',
        help: 'Number of active Node.js requests.',
        type: 'gauge',
      },
    ];

    for (const definition of defaults) {
      const name = this.resolveName(definition.name);

      if (this.metrics.has(name)) {
        continue;
      }

      this.createGauge({
        ...definition,
        name: definition.name,
      });
    }

    this.defaultMetricsRegistered = true;

    return this;
  }

  /**
   * Refresh standard process metrics.
   */
  collectDefaultMetrics() {
    if (!this.enabled || !this.config.collectDefaultMetrics) {
      return;
    }

    if (!this.defaultMetricsRegistered) {
      this.registerDefaultMetrics();
    }

    const memory = process.memoryUsage();
    const loadAverage = os.loadavg();

    const values = {
      process_uptime_seconds: process.uptime(),
      process_resident_memory_bytes: memory.rss,
      process_heap_used_bytes: memory.heapUsed,
      process_heap_total_bytes: memory.heapTotal,
      process_external_memory_bytes: memory.external,
      system_load_average_1m: loadAverage[0] || 0,
      nodejs_active_handles:
        typeof process._getActiveHandles === 'function'
          ? process._getActiveHandles().length
          : 0,
      nodejs_active_requests:
        typeof process._getActiveRequests === 'function'
          ? process._getActiveRequests().length
          : 0,
    };

    for (const [name, value] of Object.entries(values)) {
      const metric = this.metrics.get(this.resolveName(name));

      if (metric instanceof Gauge) {
        metric.set(value, this.mergeLabels());
      }
    }
  }

  /**
   * Return all metric snapshots.
   */
  snapshot() {
    if (!this.enabled) {
      return {
        enabled: false,
        timestamp: new Date().toISOString(),
        metrics: [],
      };
    }

    this.collectDefaultMetrics();

    return {
      enabled: true,
      version: METRICS_VERSION,
      timestamp: new Date().toISOString(),
      metrics: [...this.metrics.values()].map((metric) =>
        metric.snapshot(),
      ),
    };
  }

  /**
   * Export metrics in Prometheus text exposition format.
   */
  toPrometheus() {
    if (!this.enabled) {
      return '';
    }

    this.collectDefaultMetrics();

    const output = [];

    for (const metric of this.metrics.values()) {
      output.push(
        `# HELP ${metric.name} ${escapeHelp(metric.help)}`,
      );

      output.push(
        `# TYPE ${metric.name} ${metric.type}`,
      );

      for (const series of metric.collect()) {
        const labels = this.mergeLabels(series.labels);

        if (metric instanceof Histogram) {
          metric.buckets.forEach((bucket, index) => {
            output.push(
              `${metric.name}_bucket${formatLabels({
                ...labels,
                le: formatValue(bucket),
              })} ${series.bucketCounts[index]}`,
            );
          });

          output.push(
            `${metric.name}_bucket${formatLabels({
              ...labels,
              le: '+Inf',
            })} ${series.count}`,
          );

          output.push(
            `${metric.name}_sum${formatLabels(labels)} ${formatValue(series.sum)}`,
          );

          output.push(
            `${metric.name}_count${formatLabels(labels)} ${series.count}`,
          );

          continue;
        }

        output.push(
          `${metric.name}${formatLabels(labels)} ${formatValue(series.value)}`,
        );
      }

      output.push('');
    }

    return output.join('\n');
  }

  /**
   * Return a registry status summary.
   */
  getStatus() {
    return Object.freeze({
      version: METRICS_VERSION,
      enabled: this.enabled,
      metricCount: this.metrics.size,
      seriesCount: [...this.metrics.values()].reduce(
        (total, metric) => total + metric.series.size,
        0,
      ),
      defaultMetricsRegistered: this.defaultMetricsRegistered,
      createdAt: this.createdAt,
    });
  }
}

/**
 * Get the application-wide metrics registry.
 */
export function getMetricsRegistry(options = {}) {
  if (!registryInstance) {
    registryInstance = new MetricsRegistry(options);
  }

  return registryInstance;
}

/**
 * Create an independent metrics registry.
 */
export function createMetricsRegistry(options = {}) {
  return new MetricsRegistry(options);
}

/**
 * Register a counter using the shared registry.
 */
export function registerCounter(options) {
  return getMetricsRegistry().createCounter(options);
}

/**
 * Register a gauge using the shared registry.
 */
export function registerGauge(options) {
  return getMetricsRegistry().createGauge(options);
}

/**
 * Register a histogram using the shared registry.
 */
export function registerHistogram(options) {
  return getMetricsRegistry().createHistogram(options);
}

/**
 * Collect a metrics snapshot.
 */
export function collectMetrics() {
  return getMetricsRegistry().snapshot();
}

/**
 * Export Prometheus metrics.
 */
export function getPrometheusMetrics() {
  return getMetricsRegistry().toPrometheus();
}

/**
 * Express-compatible metrics endpoint handler.
 *
 * Register this handler behind suitable access controls.
 */
export function metricsHandler(options = {}) {
  const contentType =
    'text/plain; version=0.0.4; charset=utf-8';

  return (req, res, next) => {
    try {
      const registry = getMetricsRegistry();

      if (!registry.enabled) {
        return res.status(404).json({
          success: false,
          error: 'Metrics collection is disabled.',
        });
      }

      const output = registry.toPrometheus();

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');

      if (options.accessControl) {
        const allowed = options.accessControl(req);

        if (allowed !== true) {
          return res.status(403).json({
            success: false,
            error: 'Metrics access denied.',
          });
        }
      }

      return res.status(200).send(output);
    } catch (error) {
      if (typeof next === 'function') {
        return next(error);
      }

      return res.status(500).json({
        success: false,
        error: 'Unable to collect metrics.',
      });
    }
  };
}

/**
 * Reset the shared registry.
 * Intended for tests and controlled reinitialization.
 */
export function resetMetricsRegistry() {
  registryInstance = null;
}

/**
 * Return registry status.
 */
export function getMetricsStatus() {
  return getMetricsRegistry().getStatus();
}

export default getMetricsRegistry;
