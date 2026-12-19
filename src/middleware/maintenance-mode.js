'use strict';

/**
 * MedOrbits Global
 * File: src/middleware/maintenance-mode.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Control application maintenance mode.
 * - Return consistent JSON responses for API requests.
 * - Support administrator bypass.
 * - Exclude health checks and configured public routes.
 * - Provide retry information.
 *
 * Security:
 * - Maintenance settings must come from trusted server configuration.
 * - Administrator bypass requires authenticated server-side identity.
 * - Never trust client-supplied headers or query parameters for bypass.
 */

const DEFAULT_CONFIG = Object.freeze({
  enabled: false,
  message: 'MedOrbits is temporarily unavailable for scheduled maintenance.',
  code: 'MAINTENANCE_MODE',
  retryAfterSeconds: 300,
  statusCode: 503,
  bypassRoles: ['SUPER_ADMIN'],
  bypassPermissions: [],
  excludedPaths: [
    '/health',
    '/health/live',
    '/health/ready',
  ],
  includeRetryAfter: true,
});

const VALID_STATUS_CODES = new Set([503]);

function normalizePath(path) {
  if (typeof path !== 'string') {
    return '/';
  }

  const normalized = path.trim().replace(/\/+/g, '/');

  if (!normalized.startsWith('/')) {
    return `/${normalized}`;
  }

  return normalized.length > 1
    ? normalized.replace(/\/$/, '')
    : normalized;
}

function normalizeConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Maintenance configuration must be an object.');
  }

  const merged = {
    ...DEFAULT_CONFIG,
    ...config,
  };

  if (typeof merged.enabled !== 'boolean') {
    throw new TypeError('Maintenance enabled must be a boolean.');
  }

  if (
    typeof merged.message !== 'string' ||
    !merged.message.trim()
  ) {
    throw new TypeError('Maintenance message must be a non-empty string.');
  }

  if (
    !Number.isInteger(merged.retryAfterSeconds) ||
    merged.retryAfterSeconds < 1 ||
    merged.retryAfterSeconds > 86400
  ) {
    throw new RangeError(
      'retryAfterSeconds must be between 1 and 86400.',
    );
  }

  if (!VALID_STATUS_CODES.has(merged.statusCode)) {
    throw new RangeError('Maintenance statusCode must be 503.');
  }

  if (
    !Array.isArray(merged.bypassRoles) ||
    !Array.isArray(merged.bypassPermissions) ||
    !Array.isArray(merged.excludedPaths)
  ) {
    throw new TypeError('Maintenance lists must be arrays.');
  }

  return Object.freeze({
    ...merged,
    message: merged.message.trim(),
    bypassRoles: Object.freeze([...merged.bypassRoles]),
    bypassPermissions: Object.freeze([...merged.bypassPermissions]),
    excludedPaths: Object.freeze(
      merged.excludedPaths.map(normalizePath),
    ),
  });
}

function getRequestPath(req) {
  return normalizePath(req.path || req.originalUrl?.split('?')[0] || '/');
}

function isExcludedPath(req, excludedPaths) {
  const requestPath = getRequestPath(req);
  const baseUrl = normalizePath(req.baseUrl || '');

  return excludedPaths.some((path) => {
    const fullPath = normalizePath(`${baseUrl}${path}`);

    return (
      requestPath === path ||
      requestPath === fullPath
    );
  });
}

function getUserRoles(user) {
  if (!user || typeof user !== 'object') {
    return [];
  }

  const roles = Array.isArray(user.roles)
    ? user.roles
    : [user.role];

  return roles.filter((role) => typeof role === 'string');
}

function getUserPermissions(user) {
  if (!user || typeof user !== 'object') {
    return [];
  }

  return Array.isArray(user.permissions)
    ? user.permissions.filter(
        (permission) => typeof permission === 'string',
      )
    : [];
}

function hasMaintenanceBypass(user, config) {
  if (!user || typeof user !== 'object') {
    return false;
  }

  const roles = getUserRoles(user);
  const permissions = getUserPermissions(user);

  const roleAllowed = config.bypassRoles.some(
    (role) => roles.includes(role),
  );

  const permissionAllowed = config.bypassPermissions.some(
    (permission) => permissions.includes(permission),
  );

  return roleAllowed || permissionAllowed;
}

function createMaintenancePayload(config) {
  return {
    success: false,
    error: {
      code: config.code,
      message: config.message,
    },
    maintenance: true,
    retryAfterSeconds: config.retryAfterSeconds,
  };
}

/**
 * Create maintenance middleware.
 *
 * @param {Object} options
 * @returns {Function}
 */
export function createMaintenanceMode(options = {}) {
  const config = normalizeConfig(options);

  return function maintenanceMode(req, res, next) {
    if (!config.enabled) {
      return next();
    }

    if (isExcludedPath(req, config.excludedPaths)) {
      return next();
    }

    if (hasMaintenanceBypass(req.user, config)) {
      return next();
    }

    if (config.includeRetryAfter) {
      res.setHeader(
        'Retry-After',
        String(config.retryAfterSeconds),
      );
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Maintenance-Mode', 'true');

    return res
      .status(config.statusCode)
      .json(createMaintenancePayload(config));
  };
}

/**
 * Build maintenance configuration from environment variables.
 *
 * MAINTENANCE_MODE=true
 * MAINTENANCE_MESSAGE=Scheduled maintenance
 * MAINTENANCE_RETRY_AFTER=300
 *
 * @param {Object} env
 * @returns {Object}
 */
export function getMaintenanceConfig(env = process.env) {
  const enabledValue = String(
    env.MAINTENANCE_MODE ?? 'false',
  ).trim().toLowerCase();

  if (!['true', 'false', '1', '0'].includes(enabledValue)) {
    throw new TypeError('Invalid MAINTENANCE_MODE value.');
  }

  const retryAfterSeconds = Number(
    env.MAINTENANCE_RETRY_AFTER ??
    DEFAULT_CONFIG.retryAfterSeconds,
  );

  return normalizeConfig({
    enabled: ['true', '1'].includes(enabledValue),
    message:
      env.MAINTENANCE_MESSAGE ??
      DEFAULT_CONFIG.message,
    retryAfterSeconds,
  });
}

/**
 * Create middleware using environment configuration.
 */
export function maintenanceMode(options = {}) {
  return createMaintenanceMode({
    ...getMaintenanceConfig(),
    ...options,
  });
}

export {
  DEFAULT_CONFIG as MAINTENANCE_DEFAULT_CONFIG,
  normalizeConfig as normalizeMaintenanceConfig,
  hasMaintenanceBypass,
};

export default maintenanceMode;
