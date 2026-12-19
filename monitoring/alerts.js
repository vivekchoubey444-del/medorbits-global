'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * MONITORING ALERT MANAGER
 * =============================================================================
 *
 * File: /monitoring/alerts.js
 * Version: 3.2.2
 *
 * Responsibilities:
 *   - Alert creation and dispatch.
 *   - Severity classification.
 *   - Threshold evaluation.
 *   - Duplicate alert suppression.
 *   - Alert cooldown management.
 *   - Alert history.
 *   - Webhook notification delivery.
 *   - Alert lifecycle management.
 *
 * Dependencies:
 *   - Node.js built-in modules only.
 *   - ../monitoring/config.js
 *
 * Security:
 *   - No hardcoded credentials.
 *   - Webhook URLs must use HTTPS in production.
 *   - Sensitive alert data is excluded from notifications.
 *   - Notification failures do not crash the application.
 *
 * =============================================================================
 */

import { randomUUID } from 'node:crypto';

import {
  getMonitoringConfig,
} from './config.js';

export const ALERTS_VERSION = '3.2.2';

export const ALERT_SEVERITY = Object.freeze({
  INFO: 'info',
  WARNING: 'warning',
  CRITICAL: 'critical',
});

export const ALERT_STATUS = Object.freeze({
  ACTIVE: 'active',
  ACKNOWLEDGED: 'acknowledged',
  RESOLVED: 'resolved',
  SUPPRESSED: 'suppressed',
});

export const ALERT_TYPES = Object.freeze({
  APPLICATION_ERROR: 'application_error',
  HIGH_ERROR_RATE: 'high_error_rate',
  HIGH_RESPONSE_TIME: 'high_response_time',
  LOW_AVAILABILITY: 'low_availability',
  HIGH_MEMORY_USAGE: 'high_memory_usage',
  HIGH_CPU_USAGE: 'high_cpu_usage',
  HIGH_EVENT_LOOP_LAG: 'high_event_loop_lag',
  DATABASE_FAILURE: 'database_failure',
  CACHE_FAILURE: 'cache_failure',
  EXTERNAL_SERVICE_FAILURE: 'external_service_failure',
  CUSTOM: 'custom',
});

const VALID_SEVERITIES = new Set(
  Object.values(ALERT_SEVERITY)
);

const VALID_STATUSES = new Set(
  Object.values(ALERT_STATUS)
);

const DEFAULT_OPTIONS = Object.freeze({
  maxHistory: 1000,
  cooldownMs: 300000,
  deliveryTimeoutMs: 5000,
  maxRetries: 0,
  retryDelayMs: 1000,
  webhookUrl: null,
  webhookToken: null,
  requireHttps: true,
});

/**
 * Safely convert values to numbers.
 */
function toFiniteNumber(value) {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Validate a severity value.
 */
function validateSeverity(severity) {
  if (!VALID_SEVERITIES.has(severity)) {
    throw new TypeError(
      `Invalid alert severity: ${severity}`
    );
  }

  return severity;
}

/**
 * Normalize an alert message.
 */
function normalizeMessage(message) {
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('Alert message is required.');
  }

  return message.trim().slice(0, 2000);
}

/**
 * Normalize a metric name.
 */
function normalizeMetricName(name) {
  if (
    typeof name !== 'string' ||
    !/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/.test(name)
  ) {
    throw new TypeError('Invalid alert metric name.');
  }

  return name;
}

/**
 * Validate webhook URL.
 */
function validateWebhookUrl(value, requireHttps = true) {
  if (!value) {
    return null;
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    throw new TypeError('Invalid alert webhook URL.');
  }

  const allowedProtocols = requireHttps
    ? ['https:']
    : ['https:', 'http:'];

  if (!allowedProtocols.includes(url.protocol)) {
    throw new TypeError(
      'Alert webhook must use an approved HTTP protocol.'
    );
  }

  if (url.username || url.password) {
    throw new TypeError(
      'Webhook URLs must not contain embedded credentials.'
    );
  }

  return url.toString();
}

/**
 * Create a safe alert payload.
 *
 * Arbitrary input data is not copied into outbound notifications.
 */
function createSafePayload(alert) {
  return {
    id: alert.id,
    type: alert.type,
    severity: alert.severity,
    status: alert.status,
    message: alert.message,
    source: alert.source,
    fingerprint: alert.fingerprint,
    createdAt: alert.createdAt,
    service: alert.service,
    environment: alert.environment,
  };
}

/**
 * Generate a stable alert fingerprint.
 */
function createFingerprint({ type, source, metric }) {
  return [
    type,
    source || 'application',
    metric || 'general',
  ].join(':');
}

/**
 * Sleep for a specified duration.
 */
function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Alert manager.
 */
export class AlertManager {
  constructor(options = {}) {
    const monitoringConfig = getMonitoringConfig();

    this.options = Object.freeze({
      ...DEFAULT_OPTIONS,
      cooldownMs:
        monitoringConfig.alerts.cooldownMs ??
        DEFAULT_OPTIONS.cooldownMs,
      ...options,
    });

    if (
      !Number.isInteger(this.options.maxHistory) ||
      this.options.maxHistory < 1
    ) {
      throw new RangeError(
        'maxHistory must be a positive integer.'
      );
    }

    if (
      !Number.isFinite(this.options.cooldownMs) ||
      this.options.cooldownMs < 0
    ) {
      throw new RangeError(
        'cooldownMs must be a non-negative number.'
      );
    }

    this.enabled = monitoringConfig.enabled &&
      monitoringConfig.alerts.enabled;

    this.alerts = new Map();
    this.history = [];
    this.cooldowns = new Map();
    this.listeners = new Set();

    this.webhookUrl = validateWebhookUrl(
      this.options.webhookUrl,
      this.options.requireHttps
    );

    this.metrics = {
      created: 0,
      dispatched: 0,
      suppressed: 0,
      resolved: 0,
      failed: 0,
      deliveryFailures: 0,
    };
  }

  /**
   * Register an alert listener.
   */
  onAlert(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError(
        'Alert listener must be a function.'
      );
    }

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Notify local listeners.
   */
  async emit(event, alert) {
    const payload = Object.freeze(
      createSafePayload(alert)
    );

    for (const listener of this.listeners) {
      try {
        await listener(event, payload);
      } catch {
        this.metrics.failed += 1;
      }
    }
  }

  /**
   * Check whether an alert is within its cooldown period.
   */
  isCoolingDown(fingerprint) {
    const lastTriggered = this.cooldowns.get(fingerprint);

    if (!lastTriggered) {
      return false;
    }

    return Date.now() - lastTriggered <
      this.options.cooldownMs;
  }

  /**
   * Record an alert in history.
   */
  record(alert) {
    this.history.push({
      ...alert,
      metadata: undefined,
    });

    if (this.history.length > this.options.maxHistory) {
      this.history.splice(
        0,
        this.history.length - this.options.maxHistory
      );
    }
  }

  /**
   * Create and dispatch an alert.
   */
  async create(input = {}) {
    if (!this.enabled) {
      return {
        created: false,
        reason: 'alerts_disabled',
      };
    }

    const severity = validateSeverity(
      input.severity || ALERT_SEVERITY.WARNING
    );

    const message = normalizeMessage(input.message);

    const type = input.type || ALERT_TYPES.CUSTOM;

    if (
      typeof type !== 'string' ||
      !/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/.test(type)
    ) {
      throw new TypeError('Invalid alert type.');
    }

    const source = typeof input.source === 'string'
      ? input.source.slice(0, 100)
      : 'application';

    const metric = input.metric
      ? normalizeMetricName(input.metric)
      : 'general';

    const fingerprint = input.fingerprint
      ? String(input.fingerprint).slice(0, 200)
      : createFingerprint({ type, source, metric });

    if (this.isCoolingDown(fingerprint)) {
      this.metrics.suppressed += 1;

      return {
        created: false,
        reason: 'cooldown',
        fingerprint,
      };
    }

    const now = new Date().toISOString();

    const alert = {
      id: randomUUID(),
      type,
      severity,
      status: ALERT_STATUS.ACTIVE,
      message,
      source,
      metric,
      fingerprint,
      createdAt: now,
      updatedAt: now,
      service: 'medorbits-global',
      environment: process.env.NODE_ENV || 'development',
      metadata: input.metadata &&
        typeof input.metadata === 'object' &&
        !Array.isArray(input.metadata)
        ? input.metadata
        : {},
    };

    this.alerts.set(alert.id, alert);
    this.cooldowns.set(fingerprint, Date.now());

    this.metrics.created += 1;

    this.record(alert);

    await this.emit('created', alert);

    const delivery = await this.dispatch(alert);

    return {
      created: true,
      alert: createSafePayload(alert),
      delivery,
    };
  }

  /**
   * Dispatch an alert to the configured webhook.
   */
  async dispatch(alert) {
    if (!this.webhookUrl) {
      return {
        delivered: false,
        reason: 'webhook_not_configured',
      };
    }

    const payload = createSafePayload(alert);

    for (
      let attempt = 0;
      attempt <= this.options.maxRetries;
      attempt += 1
    ) {
      try {
        const controller = new AbortController();

        const timeout = setTimeout(
          () => controller.abort(),
          this.options.deliveryTimeoutMs
        );

        try {
          const headers = {
            'Content-Type': 'application/json',
            'User-Agent': 'MedOrbits-Monitoring/3.2.2',
          };

          if (this.options.webhookToken) {
            headers.Authorization =
              `Bearer ${this.options.webhookToken}`;
          }

          const response = await fetch(this.webhookUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            signal: controller.signal,
            redirect: 'error',
          });

          if (!response.ok) {
            throw new Error(
              `Webhook returned HTTP ${response.status}.`
            );
          }

          this.metrics.dispatched += 1;

          return {
            delivered: true,
            statusCode: response.status,
          };
        } finally {
          clearTimeout(timeout);
        }
      } catch {
        this.metrics.deliveryFailures += 1;

        if (attempt < this.options.maxRetries) {
          await delay(
            this.options.retryDelayMs * (attempt + 1)
          );
        }
      }
    }

    return {
      delivered: false,
      reason: 'delivery_failed',
    };
  }

  /**
   * Acknowledge an active alert.
   */
  async acknowledge(alertId, acknowledgedBy = 'system') {
    const alert = this.alerts.get(alertId);

    if (!alert || alert.status !== ALERT_STATUS.ACTIVE) {
      return {
        success: false,
        reason: 'alert_not_active',
      };
    }

    alert.status = ALERT_STATUS.ACKNOWLEDGED;
    alert.acknowledgedBy = String(acknowledgedBy).slice(0, 100);
    alert.acknowledgedAt = new Date().toISOString();
    alert.updatedAt = alert.acknowledgedAt;

    this.record(alert);

    await this.emit('acknowledged', alert);

    return {
      success: true,
      alert: createSafePayload(alert),
    };
  }

  /**
   * Resolve an alert.
   */
  async resolve(alertId, resolvedBy = 'system') {
    const alert = this.alerts.get(alertId);

    if (
      !alert ||
      ![
        ALERT_STATUS.ACTIVE,
        ALERT_STATUS.ACKNOWLEDGED,
      ].includes(alert.status)
    ) {
      return {
        success: false,
        reason: 'alert_not_resolvable',
      };
    }

    alert.status = ALERT_STATUS.RESOLVED;
    alert.resolvedBy = String(resolvedBy).slice(0, 100);
    alert.resolvedAt = new Date().toISOString();
    alert.updatedAt = alert.resolvedAt;

    this.metrics.resolved += 1;

    this.record(alert);

    await this.emit('resolved', alert);

    return {
      success: true,
      alert: createSafePayload(alert),
    };
  }

  /**
   * Get an alert by ID.
   */
  getAlert(alertId) {
    const alert = this.alerts.get(alertId);

    return alert
      ? createSafePayload(alert)
      : null;
  }

  /**
   * List alerts with optional filters.
   */
  listAlerts(filters = {}) {
    return Array.from(this.alerts.values())
      .filter((alert) => {
        if (
          filters.status &&
          alert.status !== filters.status
        ) {
          return false;
        }

        if (
          filters.severity &&
          alert.severity !== filters.severity
        ) {
          return false;
        }

        if (
          filters.type &&
          alert.type !== filters.type
        ) {
          return false;
        }

        return true;
      })
      .map(createSafePayload);
  }

  /**
   * Return alert history.
   */
  getHistory({ limit = 100 } = {}) {
    const safeLimit = Math.max(
      1,
      Math.min(Number(limit) || 100, this.options.maxHistory)
    );

    return this.history
      .slice(-safeLimit)
      .map((alert) => ({
        ...createSafePayload(alert),
      }));
  }

  /**
   * Evaluate a metric against configured thresholds.
   */
  async evaluateMetric(name, value) {
    const metric = normalizeMetricName(name);
    const numericValue = toFiniteNumber(value);

    if (numericValue === null) {
      throw new TypeError(
        'Metric value must be a finite number.'
      );
    }

    const config = getMonitoringConfig();

    const thresholdMap = {
      responseTime: {
        warning: config.alerts.responseTimeWarningMs,
        critical: config.alerts.responseTimeCriticalMs,
        type: ALERT_TYPES.HIGH_RESPONSE_TIME,
        message: 'Application response time exceeded its threshold.',
      },

      memoryUsage: {
        warning: config.performance.memoryWarningPercent,
        critical: config.performance.memoryCriticalPercent,
        type: ALERT_TYPES.HIGH_MEMORY_USAGE,
        message: 'Application memory usage exceeded its threshold.',
      },

      cpuUsage: {
        warning: config.performance.cpuWarningPercent,
        critical: config.performance.cpuCriticalPercent,
        type: ALERT_TYPES.HIGH_CPU_USAGE,
        message: 'Application CPU usage exceeded its threshold.',
      },

      eventLoopLag: {
        warning: config.performance.eventLoopWarningMs,
        critical: config.performance.eventLoopCriticalMs,
        type: ALERT_TYPES.HIGH_EVENT_LOOP_LAG,
        message: 'Application event loop lag exceeded its threshold.',
      },
    };

    const threshold = thresholdMap[metric];

    if (!threshold) {
      return {
        evaluated: false,
        reason: 'no_threshold_configured',
      };
    }

    let severity = null;

    if (numericValue >= threshold.critical) {
      severity = ALERT_SEVERITY.CRITICAL;
    } else if (numericValue >= threshold.warning) {
      severity = ALERT_SEVERITY.WARNING;
    }

    if (!severity) {
      return {
        evaluated: true,
        triggered: false,
        metric,
        value: numericValue,
      };
    }

    return {
      evaluated: true,
      triggered: true,
      result: await this.create({
        type: threshold.type,
        severity,
        message: threshold.message,
        metric,
        source: 'metrics',
        metadata: {
          value: numericValue,
          warningThreshold: threshold.warning,
          criticalThreshold: threshold.critical,
        },
      }),
    };
  }

  /**
   * Return operational statistics.
   */
  getStats() {
    return {
      enabled: this.enabled,
      activeAlerts: this.listAlerts({
        status: ALERT_STATUS.ACTIVE,
      }).length,

      acknowledgedAlerts: this.listAlerts({
        status: ALERT_STATUS.ACKNOWLEDGED,
      }).length,

      resolvedAlerts: this.metrics.resolved,
      historyEntries: this.history.length,
      cooldownEntries: this.cooldowns.size,
      listeners: this.listeners.size,
      ...this.metrics,
    };
  }

  /**
   * Clear expired cooldown entries.
   */
  cleanupCooldowns() {
    const now = Date.now();

    for (const [fingerprint, timestamp] of this.cooldowns) {
      if (
        now - timestamp >= this.options.cooldownMs
      ) {
        this.cooldowns.delete(fingerprint);
      }
    }

    return this.cooldowns.size;
  }

  /**
   * Clear in-memory alert state.
   *
   * Intended for tests and controlled shutdown.
   */
  clear() {
    this.alerts.clear();
    this.history.length = 0;
    this.cooldowns.clear();

    this.metrics = {
      created: 0,
      dispatched: 0,
      suppressed: 0,
      resolved: 0,
      failed: 0,
      deliveryFailures: 0,
    };
  }
}

/**
 * Default manager instance.
 */
let alertManager;

/**
 * Get the shared alert manager.
 */
export function getAlertManager(options) {
  if (!alertManager) {
    alertManager = new AlertManager(options);
  }

  return alertManager;
}

/**
 * Create an alert through the shared manager.
 */
export async function createAlert(input) {
  return getAlertManager().create(input);
}

/**
 * Evaluate a monitoring metric.
 */
export async function evaluateAlertMetric(name, value) {
  return getAlertManager().evaluateMetric(name, value);
}

/**
 * Reset the shared manager.
 *
 * Intended for automated tests.
 */
export function resetAlertManager() {
  alertManager?.clear();
  alertManager = undefined;
}

/**
 * Export alert configuration values.
 */
export const ALERT_MANAGER_DEFAULTS = DEFAULT_OPTIONS;

/**
 * Default export.
 */
export default getAlertManager;
