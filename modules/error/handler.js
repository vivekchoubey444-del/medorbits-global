/**
 * Global Error Handler
 * Centralized error handling for all routes
 */

const logger = require('../../config/logger');
const { ERROR_CODES } = require('../../config/constants');

class AppError extends Error {
  constructor(message, statusCode, errorCode = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.timestamp = new Date().toISOString();
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, field = null) {
    super(message, 400, ERROR_CODES.VALIDATION_ERROR);
    this.field = field;
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, ERROR_CODES.UNAUTHORIZED);
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, ERROR_CODES.FORBIDDEN);
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, ERROR_CODES.NOT_FOUND);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource already exists') {
    super(message, 409, ERROR_CODES.CONFLICT);
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, 429, ERROR_CODES.RATE_LIMIT_EXCEEDED);
  }
}

class PaymentError extends AppError {
  constructor(message = 'Payment processing failed') {
    super(message, 402, ERROR_CODES.PAYMENT_FAILED);
  }
}

class ServerError extends AppError {
  constructor(message = 'Internal server error', cause = null) {
    super(message, 500, ERROR_CODES.INTERNAL_ERROR);
    this.cause = cause;
  }
}

/**
 * Error handling middleware
 */
function errorHandler(err, req, res, next) {
  const error = err instanceof AppError ? err : new ServerError(err.message, err);
  
  // Log error
  const logData = {
    errorCode: error.errorCode,
    statusCode: error.statusCode,
    message: error.message,
    path: req.path,
    method: req.method,
    ip: req.ip,
    userId: req.user?.id,
  };

  if (error.statusCode >= 500) {
    logger.error('Server error', { ...logData, stack: error.stack });
  } else {
    logger.warn('Client error', logData);
  }

  // Build response
  const response = {
    success: false,
    error: {
      code: error.errorCode,
      message: error.message,
      timestamp: error.timestamp,
    },
  };

  if (error instanceof ValidationError && error.field) {
    response.error.field = error.field;
  }

  // Don't expose internal errors to client
  if (error.statusCode >= 500 && process.env.NODE_ENV === 'production') {
    response.error.message = 'An error occurred. Please try again later.';
  }

  res.status(error.statusCode).json(response);
}

/**
 * Async route wrapper for error handling
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404 handler
 */
function notFoundHandler(req, res) {
  const error = new NotFoundError('Endpoint');
  errorHandler(error, req, res, null);
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  PaymentError,
  ServerError,
  errorHandler,
  asyncHandler,
  notFoundHandler,
};
