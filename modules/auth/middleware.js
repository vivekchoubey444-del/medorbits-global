/**
 * Authentication Middleware
 * Verify JWT tokens and protect routes
 */

const jwt = require('jsonwebtoken');
const logger = require('../../config/logger');
const { AuthenticationError, AuthorizationError } = require('../error/handler');

/**
 * Verify JWT token from request
 */
function extractToken(req) {
  const authHeader = req.headers['authorization'];
  
  if (!authHeader) {
    return null;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    throw new AuthenticationError('Invalid authorization header format');
  }

  return parts[1];
}

/**
 * Verify JWT token
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AuthenticationError('Token expired');
    }
    throw new AuthenticationError('Invalid token');
  }
}

/**
 * Authentication middleware
 */
function authenticate(req, res, next) {
  try {
    const token = extractToken(req);

    if (!token) {
      throw new AuthenticationError('No token provided');
    }

    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional authentication middleware
 */
function optionalAuth(req, res, next) {
  try {
    const token = extractToken(req);

    if (token) {
      const decoded = verifyToken(token);
      req.user = decoded;
    }

    next();
  } catch (error) {
    // Silently continue without user
    next();
  }
}

/**
 * Authorization middleware - check user role
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn('Unauthorized access attempt', {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: allowedRoles,
        path: req.path,
      });
      return next(new AuthorizationError('Insufficient permissions'));
    }

    next();
  };
}

/**
 * Ownership verification middleware
 */
function verifyOwnership(req, res, next) {
  if (!req.user) {
    return next(new AuthenticationError('Authentication required'));
  }

  const resourceOwnerId = req.params.userId || req.body.userId;

  if (resourceOwnerId && req.user.id !== resourceOwnerId && req.user.role !== 'admin') {
    logger.warn('Unauthorized resource access', {
      userId: req.user.id,
      resourceOwnerId,
      path: req.path,
    });
    return next(new AuthorizationError('You do not own this resource'));
  }

  next();
}

/**
 * Refresh token middleware
 */
function requireRefreshToken(req, res, next) {
  try {
    const refreshToken = req.body.refreshToken || req.cookies.refreshToken;

    if (!refreshToken) {
      throw new AuthenticationError('Refresh token required');
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || 'refresh-secret');
    req.user = decoded;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Rate limit based on user
 */
function userRateLimit(maxRequests = 100, windowMs = 60000) {
  const userRequests = {};

  return (req, res, next) => {
    const userId = req.user?.id || req.ip;
    const now = Date.now();

    if (!userRequests[userId]) {
      userRequests[userId] = { count: 1, resetTime: now + windowMs };
    } else if (now > userRequests[userId].resetTime) {
      userRequests[userId] = { count: 1, resetTime: now + windowMs };
    } else {
      userRequests[userId].count++;
    }

    if (userRequests[userId].count > maxRequests) {
      return next(new Error('Too many requests'));
    }

    next();
  };
}

module.exports = {
  authenticate,
  optionalAuth,
  authorize,
  verifyOwnership,
  requireRefreshToken,
  userRateLimit,
  extractToken,
  verifyToken,
};
