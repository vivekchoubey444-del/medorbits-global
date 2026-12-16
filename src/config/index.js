/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/index.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Central configuration registry and public configuration exports.
 *
 * Includes:
 *   - Application configuration
 *   - API configuration
 *   - Authentication configuration
 *   - Database configuration
 *   - Feature flag configuration
 *   - Navigation configuration
 *   - Server configuration
 *   - Upload configuration
 *
 * Security:
 *   - Frontend-safe configuration only.
 *   - No private credentials or database connection strings.
 *   - Backend authorization remains mandatory.
 * =============================================================================
 */

// =============================================================================
// CONFIGURATION MODULES
// =============================================================================

import appConfig from './app.config.js';
import apiConfig from './api.config.js';
import authConfig from './auth.config.js';
import databaseConfig from './database.config.json';
import featureFlagConfig from './feature-flag.config.js';
import navigationConfig from './navigation.config.js';
import serverConfig from './server.config.js';
import uploadConfig from './upload.config.js';

// =============================================================================
// NAMESPACE EXPORTS
// =============================================================================

export * as app from './app.config.js';
export * as api from './api.config.js';
export * as auth from './auth.config.js';
export * as features from './feature-flag.config.js';
export * as navigation from './navigation.config.js';
export * as server from './server.config.js';
export * as upload from './upload.config.js';

// =============================================================================
// DATABASE CONFIGURATION
// =============================================================================

export { default as database } from './database.config.json';

// =============================================================================
// CENTRAL CONFIGURATION REGISTRY
// =============================================================================

export const CONFIG = Object.freeze({
  app: appConfig,

  api: apiConfig,

  auth: authConfig,

  database: databaseConfig,

  features: featureFlagConfig,

  navigation: navigationConfig,

  server: serverConfig,

  upload: uploadConfig
});

// =============================================================================
// INDIVIDUAL CONFIGURATION EXPORTS
// =============================================================================

export {
  appConfig,
  apiConfig,
  authConfig,
  databaseConfig,
  featureFlagConfig,
  navigationConfig,
  serverConfig,
  uploadConfig
};

// =============================================================================
// CONFIGURATION UTILITIES
// =============================================================================

export const getConfig = (section) => {
  if (
    typeof section !== 'string' ||
    !Object.prototype.hasOwnProperty.call(CONFIG, section)
  ) {
    return null;
  }

  return CONFIG[section];
};

export const hasConfig = (section) => {
  return (
    typeof section === 'string' &&
    Object.prototype.hasOwnProperty.call(CONFIG, section)
  );
};

export const getConfigSections = () => {
  return Object.keys(CONFIG);
};

// =============================================================================
// CONFIGURATION VALIDATION
// =============================================================================

export const validateConfig = () => {
  const errors = [];

  const serverValidation =
    CONFIG.server?.validateServerConfig?.();

  if (serverValidation && !serverValidation.valid) {
    errors.push(...serverValidation.errors);
  }

  const featureValidation =
    CONFIG.features?.validateFeatureFlags?.();

  if (featureValidation && !featureValidation.valid) {
    errors.push(...featureValidation.errors);
  }

  return Object.freeze({
    valid: errors.length === 0,
    sections: Object.freeze(getConfigSections()),
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// CONFIGURATION SUMMARY
// =============================================================================

export const CONFIG_METADATA = Object.freeze({
  application: 'MedOrbits Global',
  version: '3.2.2',
  module: 'central-configuration',
  sections: Object.freeze(getConfigSections()),
  format: 'ESM',
  frontendSafe: true
});

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default CONFIG;
