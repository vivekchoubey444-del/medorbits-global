'use strict';

/**
 * MedOrbits Global
 * Runtime: environment.js
 * Version: 3.2.2
 *
 * Centralized runtime environment configuration.
 */

const VALID_ENVIRONMENTS = Object.freeze([
  'development',
  'test',
  'staging',
  'production',
]);

function normalizeEnvironment(value) {
  const environment = String(value || 'development')
    .trim()
    .toLowerCase();

  if (!VALID_ENVIRONMENTS.includes(environment)) {
    throw new Error(`Invalid NODE_ENV: ${environment}`);
  }

  return environment;
}

const NODE_ENV = normalizeEnvironment(process.env.NODE_ENV);

const ENVIRONMENT = Object.freeze({
  name: NODE_ENV,
  isDevelopment: NODE_ENV === 'development',
  isTest: NODE_ENV === 'test',
  isStaging: NODE_ENV === 'staging',
  isProduction: NODE_ENV === 'production',
  isCI: process.env.CI === 'true',
});

function getEnvironment() {
  return ENVIRONMENT;
}

function isEnvironment(environment) {
  return ENVIRONMENT.name === String(environment).toLowerCase();
}

function assertProductionSafe() {
  if (!ENVIRONMENT.isProduction) return true;

  if (
    process.env.DEBUG === 'true' ||
    process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0'
  ) {
    throw new Error(
      'Unsafe runtime configuration detected in production.'
    );
  }

  return true;
}

module.exports = {
  VALID_ENVIRONMENTS,
  NODE_ENV,
  ENVIRONMENT,
  getEnvironment,
  isEnvironment,
  assertProductionSafe,
};
