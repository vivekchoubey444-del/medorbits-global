'use strict';

/**
 * MedOrbits Global
 * Routes: notification.routes.js
 * Version: 3.2.2
 *
 * Notification API routes.
 */

const express = require('express');

function createNotificationRouter({
  controller,
  authenticate,
  authorize,
} = {}) {
  if (!controller) {
    throw new TypeError('Notification controller is required.');
  }

  if (typeof authenticate !== 'function') {
    throw new TypeError('Authentication middleware is required.');
  }

  const router = express.Router();

  const bind = (method) => {
    if (typeof controller[method] !== 'function') {
      throw new TypeError(
        `Notification controller method missing: ${method}`
      );
    }

    return controller[method].bind(controller);
  };

  const requirePermission = (permission) => {
    if (typeof authorize !== 'function') {
      throw new TypeError('Authorization middleware is required.');
    }

    return authorize(permission);
  };

  // User notification endpoints.
  router.get(
    '/',
    authenticate,
    bind('list')
  );

  router.get(
    '/unread-count',
    authenticate,
    bind('unreadCount')
  );

  router.get(
    '/:id',
    authenticate,
    bind('getById')
  );

  router.patch(
    '/:id/read',
    authenticate,
    bind('markAsRead')
  );

  router.patch(
    '/read-all',
    authenticate,
    bind('markAllAsRead')
  );

  router.delete(
    '/:id',
    authenticate,
    bind('remove')
  );

  // Administrative notification management.
  router.post(
    '/',
    authenticate,
    requirePermission('notifications:create'),
    bind('create')
  );

  router.post(
    '/bulk',
    authenticate,
    requirePermission('notifications:create'),
    bind('createBulk')
  );

  router.delete(
    '/:id/permanent',
    authenticate,
    requirePermission('notifications:delete'),
    bind('delete')
  );

  return router;
}

module.exports = {
  createNotificationRouter,
};
