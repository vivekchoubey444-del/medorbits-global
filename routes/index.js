'use strict';

/**
 * MedOrbits Global
 * Routes: index.js
 * Version: 3.2.2
 *
 * Central API route registry.
 */

const express = require('express');

const ROUTE_PREFIX = '/api';

const ROUTE_DEFINITIONS = Object.freeze({
  auth: '/auth',
  users: '/users',
  admissions: '/admissions',
  applications: '/applications',
  documents: '/documents',
  notifications: '/notifications',
  payments: '/payments',
  properties: '/properties',
  internships: '/internships',
  jobs: '/jobs',
  reports: '/reports',
});

function createApiRouter(routes = {}) {
  const router = express.Router();

  for (const [name, path] of Object.entries(ROUTE_DEFINITIONS)) {
    const route = routes[name];

    if (!route) continue;

    if (typeof route !== 'function' && typeof route.use !== 'function') {
      throw new TypeError(`Invalid router: ${name}`);
    }

    router.use(path, route);
  }

  return router;
}

function mountApiRoutes(app, options = {}) {
  if (!app || typeof app.use !== 'function') {
    throw new TypeError('A valid Express application is required.');
  }

  const prefix = options.prefix || ROUTE_PREFIX;
  const router = createApiRouter(options.routes || {});

  app.use(prefix, router);

  return router;
}

module.exports = {
  ROUTE_PREFIX,
  ROUTE_DEFINITIONS,
  createApiRouter,
  mountApiRoutes,
};
