'use strict';

/**
 * MedOrbits Global -- HTTP Request Monitor
 * File: /monitoring/request-monitor.js
 * Version: 3.2.2
 *
 * Features:
 * - Express-compatible HTTP middleware.
 * - Request and correlation ID generation.
 * - Request duration and status monitoring.
 * - Active request tracking.
 * - Structured request logging.
 * - Metrics integration.
 * - Route-template labels to reduce metric cardinality.
 * - Excluded-path and custom skip support.
 * - Handles normal completion, aborted requests and closed connections.
 * - No external dependencies.
 */

import { randomUUID } from 'node:crypto';

import { getMonitoringConfig } from './config.js';
import { getLogger } from './logger.js';
import { getMetricsRegistry } from './metrics.js';

export const REQUEST_MONITOR_VERSION = '3.2.2';

export const REQUEST_MONITOR_DEFAULTS = Object.freeze({
  enabled: true,
  enableLogging: true,
  enableMetrics: true,
  requestIdHeader: 'x-request-id',
  responseIdHeader: 'x-request-id',
  trustIncomingRequestId: true,
  logSuccessfulRequests: true,
  logClientErrors: true,
  logServerErrors: true,
  includeRequestIdInResponse: true,
  excludePaths: Object.freeze([
    '/health',
    '/health/live',
    '/health/ready',
    '/metrics',
  ]),
  slowRequestThresholdMs: 1000,
  maxRequestIdLength: 128,
  maxRouteLength: 200,
});

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]+$/;

const HTTP_METHOD_PATTERN = /^[A-Z]{1,20}$/;

let monitorInstance = null;

/**
 * Resolve request monitor configuration.
 */
function resolveConfig(overrides = {}) {
  let monitoring = {};

  try {
    monitoring = getMonitoringConfig() || {};
  } catch {
    monitoring = {};
  }

  return {
    ...REQUEST_MONITOR_DEFAULTS,
    ...(monitoring.requestMonitor || {}),
    ...overrides,
    excludePaths: Array.isArray(overrides.excludePaths)
      ? [...overrides.excludePaths]
      : Array.isArray(monitoring.requestMonitor?.excludePaths)
        ? [...monitoring.requestMonitor.excludePaths]
        : [...REQUEST_MONITOR_DEFAULTS.excludePaths],
  };
}

/**
 * Safely normalize an HTTP method.
 */
function normalizeMethod(method) {
  const value = String(method || 'UNKNOWN').toUpperCase();

  return HTTP_METHOD_PATTERN.test(value)
    ? value
    : 'OTHER';
}

/**
 * Validate an incoming request ID.
 */
function normalizeRequestId(value, maxLength = 128) {
  if (Array.isArray(value)) {
    value = value[0];
  }

  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > maxLength ||
    !REQUEST_ID_PATTERN.test(value)
  ) {
    return null;
  }

  return value;
}

/**
 * Extract a safe route template.
 *
 * Avoids using arbitrary URLs as metric labels.
 */
function resolveRoute(req, maxLength = 200) {
  const routePath = req.route?.path;

  let route = null;

  if (typeof routePath === 'string') {
    route = routePath;
  } else if (
    Array.isArray(routePath) &&
    typeof routePath[0] === 'string'
  ) {
    route = routePath[0];
  }

  if (route !== null) {
    const baseUrl = typeof req.baseUrl === 'string'
      ? req.baseUrl
      : '';

    route = `${baseUrl}${route}`;
  } else {
    route = 'unmatched';
  }

  route = route
    .replace(/\/+/g, '/')
    .slice(0, maxLength);

  return route || '/';
}

/**
 * Check whether a request path is excluded.
 */
function isExcludedPath(req, paths = []) {
  const path = typeof req.path === 'string'
    ? req.path
    : '';

  return paths.some((excluded) => {
    if (typeof excluded !== 'string') {
      return false;
    }

    return path === excluded;
  });
}

/**
 * Create or reuse a metric without duplicate registration.
 */
function getOrCreateMetric(registry, type, options) {
  const name = registry.resolveName(options.name);
  const existing = registry.get(name);

  if (existing) {
    return existing;
  }

  try {
    if (type === 'counter') {
      return registry.createCounter(options);
    }

    if (type === 'gauge') {
      return registry.createGauge(options);
    }

    if (type === 'histogram') {
      return registry.createHistogram(options);
    }

    throw new TypeError(`Unsupported metric type: ${type}`);
  } catch (error) {
    const registered = registry.get(name);

    if (registered) {
      return registered;
    }

    throw error;
  }
}

/**
 * Create request monitoring metrics.
 */
function createRequestMetrics(registry) {
  return {
    requests: getOrCreateMetric(registry, 'counter', {
      name: 'http_requests_total',
      help: 'Total number of completed HTTP requests.',
      labelNames: ['method', 'route', 'status'],
    }),

    duration: getOrCreateMetric(registry, 'histogram', {
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds.',
      labelNames: ['method', 'route'],
      buckets: [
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
      ],
    }),

    active: getOrCreateMetric(registry, 'gauge', {
      name: 'http_requests_active',
      help: 'Number of currently active HTTP requests.',
      labelNames: ['method'],
    }),
  };
}

/**
 * HTTP request monitor.
 */
export class RequestMonitor {
  constructor(options = {}) {
    this.config = resolveConfig(options);

    this.logger = options.logger || getLogger();

    this.registry = options.registry || getMetricsRegistry();

    this.metrics = null;

    this.stats = {
      total: 0,
      successful: 0,
      clientErrors: 0,
      serverErrors: 0,
      aborted: 0,
      slowRequests: 0,
      active: 0,
      totalDurationMs: 0,
      lastRequestAt: null,
      lastErrorAt: null,
    };

    this.statusCounts = new Map();

    if (
      this.config.enabled &&
      this.config.enableMetrics &&
      this.registry.enabled
    ) {
      try {
        this.metrics = createRequestMetrics(this.registry);
      } catch (error) {
        this.safeLog('warn', 'Request metrics initialization failed', {
          error: error.message,
        });
      }
    }
  }

  /**
   * Determine whether monitoring is active.
   */
  get enabled() {
    return this.config.enabled !== false;
  }

  /**
   * Safely emit a structured log entry.
   */
  safeLog(level, message, metadata = {}, context = {}) {
    if (!this.config.enableLogging || !this.logger) {
      return;
    }

    try {
      this.logger.withContext(
        context,
        () => this.logger[level](message, metadata),
      );
    } catch {
      // Monitoring must not interrupt request processing.
    }
  }

  /**
   * Determine whether a request should be skipped.
   */
  shouldSkip(req) {
    if (!this.enabled) {
      return true;
    }

    if (isExcludedPath(req, this.config.excludePaths)) {
      return true;
    }

    if (typeof this.config.skip === 'function') {
      try {
        return this.config.skip(req) === true;
      } catch {
        return false;
      }
    }

    return false;
  }

  /**
   * Resolve or generate a request ID.
   */
  getRequestId(req) {
    const headerName = String(
      this.config.requestIdHeader || 'x-request-id',
    ).toLowerCase();

    let requestId = null;

    if (this.config.trustIncomingRequestId) {
      requestId = normalizeRequestId(
        req.headers?.[headerName],
        this.config.maxRequestIdLength,
      );
    }

    return requestId || randomUUID();
  }

  /**
   * Record request metrics.
   */
  recordMetrics({
    method,
    route,
    status,
    durationMs,
  }) {
    if (!this.metrics) {
      return;
    }

    try {
      this.metrics.requests.inc(1, {
        method,
        route,
        status: String(status),
      });

      this.metrics.duration.observe(
        durationMs / 1000,
        {
          method,
          route,
        },
      );
    } catch (error) {
      this.safeLog('warn', 'Unable to record request metrics', {
        error: error.message,
      });
    }
  }

  /**
   * Update active request gauge.
   */
  updateActiveMetric(method, amount) {
    if (!this.metrics?.active) {
      return;
    }

    try {
      if (amount > 0) {
        this.metrics.active.inc(amount, { method });
      } else {
        this.metrics.active.dec(Math.abs(amount), { method });
      }
    } catch {
      // Metric failures must not affect HTTP handling.
    }
  }

  /**
   * Update in-memory request statistics.
   */
  updateStats({
    status,
    durationMs,
    aborted,
  }) {
    this.stats.total += 1;
    this.stats.active = Math.max(0, this.stats.active - 1);
    this.stats.totalDurationMs += durationMs;
    this.stats.lastRequestAt = new Date().toISOString();

    if (aborted) {
      this.stats.aborted += 1;
    } else if (status >= 500) {
      this.stats.serverErrors += 1;
      this.stats.lastErrorAt = this.stats.lastRequestAt;
    } else if (status >= 400) {
      this.stats.clientErrors += 1;
    } else {
      this.stats.successful += 1;
    }

    if (
      durationMs >= this.config.slowRequestThresholdMs
    ) {
      this.stats.slowRequests += 1;
    }

    this.statusCounts.set(
      status,
      (this.statusCounts.get(status) || 0) + 1,
    );
  }

  /**
   * Log a completed request according to its outcome.
   */
  logRequest(details) {
    const {
      method,
      route,
      status,
      durationMs,
      requestId,
      aborted,
    } = details;

    const metadata = {
      method,
      route,
      statusCode: status,
      durationMs: Number(durationMs.toFixed(3)),
      aborted,
      slow: durationMs >= this.config.slowRequestThresholdMs,
    };

    const context = {
      requestId,
      correlationId: requestId,
      component: 'request-monitor',
    };

    if (status >= 500) {
      if (this.config.logServerErrors) {
        this.safeLog(
          'error',
          'HTTP request failed with server error',
          metadata,
          context,
        );
      }

      return;
    }

    if (status >= 400) {
      if (this.config.logClientErrors) {
        this.safeLog(
          'warn',
          'HTTP request completed with client error',
          metadata,
          context,
        );
      }

      return;
    }

    if (this.config.logSuccessfulRequests) {
      const slow = metadata.slow;

      this.safeLog(
        slow ? 'warn' : 'info',
        slow
          ? 'Slow HTTP request'
          : 'HTTP request completed',
        metadata,
        context,
      );
    }
  }

  /**
   * Complete request monitoring exactly once.
   */
  finalize({
    req,
    res,
    requestId,
    method,
    startTime,
    aborted = false,
  }) {
    const durationMs = Number(
      process.hrtime.bigint() - startTime,
    ) / 1e6;

    const status = aborted
      ? 499
      : Number(res.statusCode || 200);

    const route = resolveRoute(
      req,
      this.config.maxRouteLength,
    );

    const details = {
      method,
      route,
      status,
      durationMs,
      requestId,
      aborted,
    };

    this.updateStats(details);
    this.recordMetrics(details);
    this.updateActiveMetric(method, -1);
    this.logRequest(details);

    return details;
  }

  /**
   * Express-compatible middleware.
   */
  middleware() {
    return (req, res, next) => {
      if (this.shouldSkip(req)) {
        return next();
      }

      const requestId = this.getRequestId(req);
      const method = normalizeMethod(req.method);
      const startTime = process.hrtime.bigint();

      const context = {
        requestId,
        correlationId: requestId,
        component: 'request-monitor',
      };

      req.requestId = requestId;

      // Compatibility with applications that use req.id.
      if (req.id === undefined) {
        req.id = requestId;
      }

      if (this.config.includeRequestIdInResponse) {
        const header = this.config.responseIdHeader ||
          'x-request-id';

        try {
          res.setHeader(header, requestId);
        } catch {
          // Headers may already have been sent.
        }
      }

      this.stats.active += 1;
      this.updateActiveMetric(method, 1);

      let completed = false;

      const finalizeOnce = (aborted = false) => {
        if (completed) {
          return;
        }

        completed = true;

        this.finalize({
          req,
          res,
          requestId,
          method,
          startTime,
          aborted,
        });
      };

      res.once('finish', () => {
        finalizeOnce(false);
      });

      res.once('close', () => {
        if (!res.writableFinished) {
          finalizeOnce(true);
        }
      });

      req.once('aborted', () => {
        finalizeOnce(true);
      });

      try {
        return this.logger.withContext(
          context,
          () => next(),
        );
      } catch (error) {
        finalizeOnce(false);
        throw error;
      }
    };
  }

  /**
   * Return a defensive statistics snapshot.
   */
  getStats() {
    const total = this.stats.total;

    return Object.freeze({
      version: REQUEST_MONITOR_VERSION,
      enabled: this.enabled,
      ...this.stats,
      averageDurationMs: total
        ? Number(
            (this.stats.totalDurationMs / total).toFixed(3),
          )
        : 0,
      statusCounts: Object.fromEntries(this.statusCounts),
      errorRate: total
        ? Number(
            (
              (this.stats.clientErrors +
                this.stats.serverErrors) /
              total
            ).toFixed(4),
          )
        : 0,
    });
  }

  /**
   * Reset in-memory statistics.
   *
   * Does not reset the shared metrics registry.
   */
  resetStats() {
    const active = this.stats.active;

    this.stats = {
      total: 0,
      successful: 0,
      clientErrors: 0,
      serverErrors: 0,
      aborted: 0,
      slowRequests: 0,
      active,
      totalDurationMs: 0,
      lastRequestAt: null,
      lastErrorAt: null,
    };

    this.statusCounts.clear();

    return this.getStats();
  }
}

/**
 * Create an independent request monitor.
 */
export function createRequestMonitor(options = {}) {
  return new RequestMonitor(options);
}

/**
 * Get the application-wide request monitor.
 */
export function getRequestMonitor(options = {}) {
  if (!monitorInstance) {
    monitorInstance = createRequestMonitor(options);
  }

  return monitorInstance;
}

/**
 * Express-compatible middleware factory.
 */
export function requestMonitorMiddleware(options = {}) {
  return getRequestMonitor(options).middleware();
}

/**
 * Alias for requestMonitorMiddleware.
 */
export const requestMonitor = requestMonitorMiddleware;

/**
 * Get request monitor statistics.
 */
export function getRequestMonitorStats() {
  return getRequestMonitor().getStats();
}

/**
 * Reset request monitor statistics.
 */
export function resetRequestMonitorStats() {
  return getRequestMonitor().resetStats();
}

/**
 * Reset the singleton.
 * Intended for tests and controlled application reinitialization.
 */
export function resetRequestMonitor() {
  monitorInstance = null;
}

export default requestMonitorMiddleware;
