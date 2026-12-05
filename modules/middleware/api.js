/**
 * API Middleware
 * Request validation, logging, and response formatting
 */

const logger = require('../../config/logger');
const { ValidationError, AuthenticationError } = require('../error/handler');

/**
 * Request logging middleware
 */
function requestLogger(req, res, next) {
  const startTime = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    logger.info('HTTP Request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userId: req.user?.id,
      userAgent: req.get('user-agent'),
    });
  });

  next();
}

/**
 * Request validation middleware
 */
function validateRequest(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const details = error.details.map(d => ({
        field: d.path.join('.'),
        message: d.message,
      }));
      return next(new ValidationError(
        `Validation failed: ${details.map(d => d.message).join(', ')}`,
        details[0]?.field
      ));
    }

    req.validatedData = value;
    next();
  };
}

/**
 * Response formatter middleware
 */
function responseFormatter(req, res, next) {
  const originalJson = res.json;

  res.json = function(data) {
    if (data && !data.hasOwnProperty('success')) {
      const formatted = {
        success: true,
        data: data,
        timestamp: new Date().toISOString(),
      };
      return originalJson.call(this, formatted);
    }
    return originalJson.call(this, data);
  };

  next();
}

/**
 * Request sanitization middleware
 */
function sanitizeRequest(req, res, next) {
  const sanitizeString = (str) => {
    if (typeof str !== 'string') return str;
    return str
      .replace(/[<>]/g, '')
      .replace(/javascript:/gi, '')
      .trim();
  };

  const sanitizeObject = (obj) => {
    if (Array.isArray(obj)) {
      return obj.map(sanitizeObject);
    }
    if (obj !== null && typeof obj === 'object') {
      return Object.fromEntries(
        Object.entries(obj).map(([key, value]) => [
          key,
          sanitizeObject(value),
        ])
      );
    }
    return sanitizeString(obj);
  };

  if (req.body) {
    req.body = sanitizeObject(req.body);
  }
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }

  next();
}

/**
 * API key validation middleware
 */
function validateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey) {
    return next(new AuthenticationError('API key required'));
  }

  if (apiKey !== process.env.API_KEY) {
    return next(new AuthenticationError('Invalid API key'));
  }

  next();
}

/**
 * Request size limit middleware
 */
function requestSizeLimit(limit = '10mb') {
  return (req, res, next) => {
    const express = require('express');
    return express.json({ limit })(req, res, next);
  };
}

/**
 * Compression middleware for responses
 */
function compressionMiddleware() {
  const compression = require('compression');
  return compression({
    threshold: 1024,
    level: 6,
  });
}

/**
 * Cache control headers
 */
function cacheControl(options = {}) {
  const {
    maxAge = 3600,
    isPublic = false,
    noCache = false,
  } = options;

  return (req, res, next) => {
    if (noCache) {
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else {
      const visibility = isPublic ? 'public' : 'private';
      res.set('Cache-Control', `${visibility}, max-age=${maxAge}`);
    }
    next();
  };
}

/**
 * API versioning middleware
 */
function apiVersion(version = 'v1') {
  return (req, res, next) => {
    req.apiVersion = version;
    res.set('X-API-Version', version);
    next();
  };
}

/**
 * Request ID tracking
 */
function requestIdTracker(req, res, next) {
  const crypto = require('crypto');
  req.id = req.get('x-request-id') || crypto.randomUUID();
  res.set('X-Request-ID', req.id);
  next();
}

/**
 * Pagination helper
 */
function pagination(req, res, next) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  req.pagination = { page, limit, skip };
  next();
}

/**
 * Sorting helper
 */
function sorting(req, res, next) {
  const sortBy = req.query.sortBy || 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  req.sort = { [sortBy]: sortOrder };
  next();
}

/**
 * Filtering helper
 */
function filtering(allowedFields = []) {
  return (req, res, next) => {
    const filter = {};
    
    allowedFields.forEach(field => {
      if (req.query[field]) {
        filter[field] = req.query[field];
      }
    });

    req.filter = filter;
    next();
  };
}

module.exports = {
  requestLogger,
  validateRequest,
  responseFormatter,
  sanitizeRequest,
  validateApiKey,
  requestSizeLimit,
  compressionMiddleware,
  cacheControl,
  apiVersion,
  requestIdTracker,
  pagination,
  sorting,
  filtering,
};
