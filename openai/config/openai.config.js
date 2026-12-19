'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : openai.config.js
 * Directory  : /openai/config/
 * Version    : 3.2.2
 * Module     : ES Module
 * Runtime    : Node.js 22+
 *
 * PURPOSE
 *
 * Central configuration for OpenAI services across MedOrbits.
 *
 * FEATURES
 * - Feature enablement.
 * - Model configuration.
 * - API request limits.
 * - Timeout and retry policies.
 * - Responses API configuration.
 * - Chat Completions configuration.
 * - Embeddings configuration.
 * - Moderation configuration.
 * - Tool execution policies.
 * - Data privacy controls.
 * - Usage and cost monitoring settings.
 * - Environment validation.
 *
 * SECURITY
 * - Never expose API keys.
 * - Keep sensitive student data out of logs.
 * - Do not execute untrusted tool calls.
 * - Apply authorization before AI operations.
 *
 * ============================================================================
 */

import {
  getOpenAIEnvironmentConfig,
  validateEnvironment,
} from './environment.config.js';

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const OPENAI_CONFIG_VERSION = '3.2.2';

export const OPENAI_FEATURES = Object.freeze({
  RESPONSES: 'responses',
  CHAT: 'chat',
  EMBEDDINGS: 'embeddings',
  MODERATION: 'moderation',
  FILES: 'files',
  WEBHOOKS: 'webhooks',
  STREAMING: 'streaming',
  TOOLS: 'tools',
});

export const OPENAI_DEFAULTS = Object.freeze({
  enabled: false,

  timeoutMs: 30000,

  maxRetries: 2,

  maxRequestBytes: 10 * 1024 * 1024,

  maxResponseBytes: 10 * 1024 * 1024,

  maxConcurrentRequests: 10,

  maxInputCharacters: 100000,

  maxOutputTokens: 4096,

  temperature: 0.2,

  logRequests: false,

  storeResponses: false,
});

/* ============================================================================
 * 2. MODEL CONFIGURATION
 * ============================================================================
 */

export const OPENAI_MODELS = Object.freeze({
  responses: process.env.OPENAI_MODEL || null,

  chat: process.env.OPENAI_CHAT_MODEL || null,

  embeddings:
    process.env.OPENAI_EMBEDDING_MODEL || null,

  moderation:
    process.env.OPENAI_MODERATION_MODEL ||
    'omni-moderation-latest',
});

/* ============================================================================
 * 3. FEATURE CONFIGURATION
 * ============================================================================
 */

export const OPENAI_FEATURE_CONFIG = Object.freeze({
  responses: true,

  chat: true,

  embeddings: true,

  moderation: true,

  files: false,

  webhooks: false,

  streaming: true,

  tools: false,
});

/* ============================================================================
 * 4. REQUEST CONFIGURATION
 * ============================================================================
 */

export const OPENAI_REQUEST_CONFIG = Object.freeze({
  timeoutMs: OPENAI_DEFAULTS.timeoutMs,

  maxRetries: OPENAI_DEFAULTS.maxRetries,

  maxRequestBytes: OPENAI_DEFAULTS.maxRequestBytes,

  maxResponseBytes: OPENAI_DEFAULTS.maxResponseBytes,

  maxConcurrentRequests:
    OPENAI_DEFAULTS.maxConcurrentRequests,

  maxInputCharacters:
    OPENAI_DEFAULTS.maxInputCharacters,

  maxOutputTokens:
    OPENAI_DEFAULTS.maxOutputTokens,

  defaultTemperature:
    OPENAI_DEFAULTS.temperature,
});

/* ============================================================================
 * 5. PRIVACY CONFIGURATION
 * ============================================================================
 */

export const OPENAI_PRIVACY_CONFIG = Object.freeze({
  storeResponses: false,

  logPrompts: false,

  logCompletions: false,

  logRequestBodies: false,

  logResponseBodies: false,

  redactSensitiveData: true,

  requireAuthorization: true,

  allowPersonalData: false,

  allowMedicalRecords: false,

  allowIdentityDocuments: false,

  requireHumanReviewForAdmissions: true,
});

/* ============================================================================
 * 6. TOOL EXECUTION POLICY
 * ============================================================================
 */

export const OPENAI_TOOL_CONFIG = Object.freeze({
  enabled: false,

  requireExplicitAllowlist: true,

  requireAuthorization: true,

  requireInputValidation: true,

  requireOutputValidation: true,

  allowAutomaticExecution: false,

  maxToolCalls: 5,

  maxExecutionTimeMs: 30000,
});

/* ============================================================================
 * 7. RATE LIMIT CONFIGURATION
 * ============================================================================
 */

export const OPENAI_RATE_LIMIT_CONFIG = Object.freeze({
  enabled: true,

  windowMs: 60000,

  maxRequests: 60,

  maxRequestsPerUser: 20,

  maxRequestsPerIp: 30,

  rejectWhenExceeded: true,
});

/* ============================================================================
 * 8. COST AND USAGE CONFIGURATION
 * ============================================================================
 */

export const OPENAI_USAGE_CONFIG = Object.freeze({
  trackingEnabled: true,

  recordTokenUsage: true,

  recordModelUsage: true,

  recordRequestDuration: true,

  recordEstimatedCost: false,

  dailyRequestLimit: 10000,

  monthlyRequestLimit: 200000,

  alertOnLimitExceeded: true,
});

/* ============================================================================
 * 9. ENVIRONMENT CONFIGURATION
 * ============================================================================
 */

function getEnvironmentSettings() {
  validateEnvironment();

  return getOpenAIEnvironmentConfig();
}

/* ============================================================================
 * 10. CONFIGURATION VALIDATION
 * ============================================================================
 */

export function validateOpenAIConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new TypeError('OpenAI configuration must be an object.');
  }

  if (
    !Number.isInteger(config.timeoutMs) ||
    config.timeoutMs < 1000 ||
    config.timeoutMs > 300000
  ) {
    throw new Error('Invalid OpenAI timeout configuration.');
  }

  if (
    !Number.isInteger(config.maxRetries) ||
    config.maxRetries < 0 ||
    config.maxRetries > 10
  ) {
    throw new Error('Invalid OpenAI retry configuration.');
  }

  if (
    !Number.isInteger(config.maxRequestBytes) ||
    config.maxRequestBytes < 1024
  ) {
    throw new Error('Invalid OpenAI request size limit.');
  }

  if (
    !Number.isInteger(config.maxConcurrentRequests) ||
    config.maxConcurrentRequests < 1
  ) {
    throw new Error('Invalid OpenAI concurrency limit.');
  }

  return true;
}

/* ============================================================================
 * 11. CONFIGURATION FACTORY
 * ============================================================================
 */

export function createOpenAIConfig(overrides = {}) {
  if (
    !overrides ||
    typeof overrides !== 'object' ||
    Array.isArray(overrides)
  ) {
    throw new TypeError('OpenAI configuration overrides must be an object.');
  }

  const environment = getEnvironmentSettings();

  const config = {
    version: OPENAI_CONFIG_VERSION,

    enabled: environment.enabled,

    environment: environment.environment,

    models: {
      responses:
        environment.model ||
        OPENAI_MODELS.responses,

      chat:
        process.env.OPENAI_CHAT_MODEL ||
        OPENAI_MODELS.chat,

      embeddings:
        environment.embeddingModel ||
        OPENAI_MODELS.embeddings,

      moderation:
        environment.moderationModel ||
        OPENAI_MODELS.moderation,
    },

    request: {
      timeoutMs: environment.timeoutMs,

      maxRetries: environment.maxRetries,

      maxRequestBytes: OPENAI_DEFAULTS.maxRequestBytes,

      maxResponseBytes: OPENAI_DEFAULTS.maxResponseBytes,

      maxConcurrentRequests:
        OPENAI_DEFAULTS.maxConcurrentRequests,

      maxInputCharacters:
        OPENAI_DEFAULTS.maxInputCharacters,

      maxOutputTokens:
        OPENAI_DEFAULTS.maxOutputTokens,

      temperature:
        OPENAI_DEFAULTS.temperature,
    },

    features: {
      ...OPENAI_FEATURE_CONFIG,
    },

    privacy: {
      ...OPENAI_PRIVACY_CONFIG,
    },

    tools: {
      ...OPENAI_TOOL_CONFIG,
    },

    rateLimit: {
      ...OPENAI_RATE_LIMIT_CONFIG,
    },

    usage: {
      ...OPENAI_USAGE_CONFIG,
    },

    ...overrides,
  };

  validateOpenAIConfig(config.request);

  return deepFreeze(config);
}

/* ============================================================================
 * 12. CONFIGURATION UTILITIES
 * ============================================================================
 */

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) {
    return value;
  }

  Object.freeze(value);

  for (const child of Object.values(value)) {
    deepFreeze(child);
  }

  return value;
}

export function getOpenAIFeatureStatus(feature, config = getOpenAIConfig()) {
  if (!Object.prototype.hasOwnProperty.call(config.features, feature)) {
    return false;
  }

  return config.enabled && config.features[feature] === true;
}

export function getOpenAIModelConfig(config = getOpenAIConfig()) {
  return Object.freeze({
    ...config.models,
  });
}

export function getOpenAISafeConfig(config = getOpenAIConfig()) {
  return deepFreeze({
    version: config.version,

    enabled: config.enabled,

    environment: config.environment,

    models: config.models,

    request: config.request,

    features: config.features,

    privacy: config.privacy,

    tools: config.tools,

    rateLimit: config.rateLimit,

    usage: config.usage,
  });
}

/* ============================================================================
 * 13. CONFIGURATION SINGLETON
 * ============================================================================
 */

let configurationInstance = null;

export function getOpenAIConfig() {
  if (!configurationInstance) {
    configurationInstance = createOpenAIConfig();
  }

  return configurationInstance;
}

export function resetOpenAIConfig() {
  configurationInstance = null;
}

/* ============================================================================
 * 14. DEFAULT EXPORT
 * ============================================================================
 */

const openAIConfig = Object.freeze({
  OPENAI_CONFIG_VERSION,

  OPENAI_FEATURES,

  OPENAI_DEFAULTS,

  OPENAI_MODELS,

  OPENAI_FEATURE_CONFIG,

  OPENAI_REQUEST_CONFIG,

  OPENAI_PRIVACY_CONFIG,

  OPENAI_TOOL_CONFIG,

  OPENAI_RATE_LIMIT_CONFIG,

  OPENAI_USAGE_CONFIG,

  createOpenAIConfig,

  validateOpenAIConfig,

  getOpenAIConfig,

  getOpenAIFeatureStatus,

  getOpenAIModelConfig,

  getOpenAISafeConfig,

  resetOpenAIConfig,
});

export default openAIConfig;
