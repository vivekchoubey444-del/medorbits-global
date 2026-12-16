/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/app.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized application configuration.
 *
 * Responsibilities:
 *   - Application metadata
 *   - Runtime environment
 *   - API configuration
 *   - Feature flags
 *   - Localization
 *   - UI defaults
 *   - Pagination
 *   - Application branding
 *
 * Security:
 *   - No server-side secrets exposed.
 *   - Only public VITE_ environment variables are consumed.
 * =============================================================================
 */

const env = import.meta.env ?? {};

/* -------------------------------------------------------------------------- */
/* Environment utilities                                                     */
/* -------------------------------------------------------------------------- */

const getString = (value, fallback = '') => {
  if (typeof value !== 'string' || !value.trim()) {
    return fallback;
  }

  return value.trim();
};

const getBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).toLowerCase() === 'true';
};

const getNumber = (value, fallback, minimum = 1, maximum = 10000) => {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(maximum, Math.max(minimum, Math.floor(parsed)));
};

/* -------------------------------------------------------------------------- */
/* Environment                                                               */
/* -------------------------------------------------------------------------- */

const ENVIRONMENTS = Object.freeze({
  DEVELOPMENT: 'development',
  TEST: 'test',
  STAGING: 'staging',
  PRODUCTION: 'production',
});

const environment = getString(
  env.VITE_APP_ENV,
  env.MODE === 'production'
    ? ENVIRONMENTS.PRODUCTION
    : ENVIRONMENTS.DEVELOPMENT,
);

const isProduction = environment === ENVIRONMENTS.PRODUCTION;
const isDevelopment = environment === ENVIRONMENTS.DEVELOPMENT;
const isTest = environment === ENVIRONMENTS.TEST;
const isStaging = environment === ENVIRONMENTS.STAGING;

/* -------------------------------------------------------------------------- */
/* Application metadata                                                      */
/* -------------------------------------------------------------------------- */

export const APP_CONFIG = Object.freeze({
  name: 'MedOrbits',
  fullName: 'MedOrbits Global',
  shortName: 'MedOrbits',
  description:
    'Medical education, admissions, student services and career guidance platform.',
  version: getString(env.VITE_APP_VERSION, '3.2.2'),
  website: getString(env.VITE_APP_WEBSITE, 'https://medorbits.in'),
  supportEmail: getString(
    env.VITE_SUPPORT_EMAIL,
    'support@medorbits.in',
  ),
  copyright: 'MedOrbits Global',
  license: 'UNLICENSED',
});

/* -------------------------------------------------------------------------- */
/* Runtime configuration                                                     */
/* -------------------------------------------------------------------------- */

export const RUNTIME_CONFIG = Object.freeze({
  environment,
  mode: getString(env.MODE, environment),
  isProduction,
  isDevelopment,
  isTest,
  isStaging,
  debug: getBoolean(env.VITE_APP_DEBUG, isDevelopment),
  logLevel: getString(
    env.VITE_LOG_LEVEL,
    isProduction ? 'error' : 'debug',
  ),
});

/* -------------------------------------------------------------------------- */
/* API configuration                                                         */
/* -------------------------------------------------------------------------- */

const rawApiBaseUrl = getString(
  env.VITE_API_BASE_URL,
  '/api',
);

const validateApiBaseUrl = (value) => {
  if (value.startsWith('/')) {
    if (value.startsWith('//')) {
      throw new Error('Protocol-relative API URLs are not permitted.');
    }

    return value.replace(/\/+$/, '') || '/';
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error('VITE_API_BASE_URL must be a valid URL or path.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('API URL must use HTTP or HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('API URLs must not contain credentials.');
  }

  return value.replace(/\/+$/, '');
};

export const API_CONFIG = Object.freeze({
  baseURL: validateApiBaseUrl(rawApiBaseUrl),

  timeout: getNumber(
    env.VITE_API_TIMEOUT,
    30000,
    1000,
    120000,
  ),

  retryAttempts: getNumber(
    env.VITE_API_RETRY_ATTEMPTS,
    2,
    0,
    5,
  ),

  withCredentials: getBoolean(
    env.VITE_API_WITH_CREDENTIALS,
    true,
  ),

  headers: Object.freeze({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }),
});

/* -------------------------------------------------------------------------- */
/* Feature flags                                                              */
/* -------------------------------------------------------------------------- */

export const FEATURE_FLAGS = Object.freeze({
  authentication: getBoolean(env.VITE_FEATURE_AUTH, true),

  studentPortal: getBoolean(
    env.VITE_FEATURE_STUDENT_PORTAL,
    true,
  ),

  admissions: getBoolean(
    env.VITE_FEATURE_ADMISSIONS,
    true,
  ),

  collegeDirectory: getBoolean(
    env.VITE_FEATURE_COLLEGE_DIRECTORY,
    true,
  ),

  scholarship: getBoolean(
    env.VITE_FEATURE_SCHOLARSHIPS,
    true,
  ),

  careerGuidance: getBoolean(
    env.VITE_FEATURE_CAREER_GUIDANCE,
    true,
  ),

  jobAssistance: getBoolean(
    env.VITE_FEATURE_JOB_ASSISTANCE,
    true,
  ),

  recruitment: getBoolean(
    env.VITE_FEATURE_RECRUITMENT,
    true,
  ),

  notifications: getBoolean(
    env.VITE_FEATURE_NOTIFICATIONS,
    true,
  ),

  aiAssistant: getBoolean(
    env.VITE_FEATURE_AI_ASSISTANT,
    false,
  ),

  liveChat: getBoolean(
    env.VITE_FEATURE_LIVE_CHAT,
    false,
  ),

  analytics: getBoolean(
    env.VITE_FEATURE_ANALYTICS,
    isProduction,
  ),
});

/* -------------------------------------------------------------------------- */
/* Localization                                                               */
/* -------------------------------------------------------------------------- */

export const I18N_CONFIG = Object.freeze({
  defaultLanguage: getString(
    env.VITE_DEFAULT_LANGUAGE,
    'en',
  ),

  fallbackLanguage: 'en',

  supportedLanguages: Object.freeze([
    'en',
    'hi',
    'bn',
    'as',
    'ne',
    'mr',
    'gu',
    'pa',
    'ur',
    'or',
    'ps',
    'fa',
    'fr',
    'de',
    'es',
    'zh',
    'ar',
    'ru',
    'ka',
    'kk',
    'uz',
    'ky',
  ]),

  translationDirectory: '/locales',

  detectBrowserLanguage: getBoolean(
    env.VITE_DETECT_BROWSER_LANGUAGE,
    true,
  ),

  persistLanguage: true,
});

/* -------------------------------------------------------------------------- */
/* User interface configuration                                               */
/* -------------------------------------------------------------------------- */

export const UI_CONFIG = Object.freeze({
  theme: getString(
    env.VITE_DEFAULT_THEME,
    'system',
  ),

  supportedThemes: Object.freeze([
    'light',
    'dark',
    'system',
  ]),

  animation: getBoolean(
    env.VITE_ENABLE_ANIMATIONS,
    true,
  ),

  reducedMotionSupport: true,

  defaultLayout: 'default',

  sidebar: Object.freeze({
    collapsible: true,
    defaultExpanded: true,
  }),

  notifications: Object.freeze({
    position: 'top-right',
    duration: 5000,
    maximumVisible: 5,
  }),

  responsive: true,
});

/* -------------------------------------------------------------------------- */
/* Pagination                                                                 */
/* -------------------------------------------------------------------------- */

export const PAGINATION_CONFIG = Object.freeze({
  defaultPage: 1,

  defaultLimit: getNumber(
    env.VITE_DEFAULT_PAGE_SIZE,
    20,
    5,
    100,
  ),

  maximumLimit: 100,

  pageSizeOptions: Object.freeze([
    10,
    20,
    50,
    100,
  ]),
});

/* -------------------------------------------------------------------------- */
/* Security configuration                                                    */
/* -------------------------------------------------------------------------- */

export const SECURITY_CONFIG = Object.freeze({
  forceHttps: isProduction,

  exposeDebugInformation: !isProduction,

  allowUnsafeOperations: false,

  exposeServerSecrets: false,

  enableClientErrorDetails: !isProduction,

  requireAuthenticatedApi: true,
});

/* -------------------------------------------------------------------------- */
/* Storage configuration                                                     */
/* -------------------------------------------------------------------------- */

export const STORAGE_CONFIG = Object.freeze({
  languageKey: 'medorbits.language',
  themeKey: 'medorbits.theme',
  sessionKey: 'medorbits.session',

  persistPreferences: true,

  // Authentication tokens should preferably use secure,
  // HttpOnly server-managed cookies.
  persistAuthenticationTokens: false,
});

/* -------------------------------------------------------------------------- */
/* Branding                                                                   */
/* -------------------------------------------------------------------------- */

export const BRAND_CONFIG = Object.freeze({
  name: 'MedOrbits',
  tagline: 'Your Gateway to Medical Education and Career Growth',
  website: APP_CONFIG.website,

  logo: '/assets/images/logo.svg',
  favicon: '/favicon.ico',

  support: Object.freeze({
    email: APP_CONFIG.supportEmail,
  }),
});

/* -------------------------------------------------------------------------- */
/* Complete application configuration                                        */
/* -------------------------------------------------------------------------- */

export const APP_SETTINGS = Object.freeze({
  app: APP_CONFIG,
  runtime: RUNTIME_CONFIG,
  api: API_CONFIG,
  features: FEATURE_FLAGS,
  localization: I18N_CONFIG,
  ui: UI_CONFIG,
  pagination: PAGINATION_CONFIG,
  security: SECURITY_CONFIG,
  storage: STORAGE_CONFIG,
  branding: BRAND_CONFIG,
});

/* -------------------------------------------------------------------------- */
/* Configuration helpers                                                     */
/* -------------------------------------------------------------------------- */

export const isFeatureEnabled = (featureName) => {
  return FEATURE_FLAGS[featureName] === true;
};

export const isSupportedLanguage = (language) => {
  return I18N_CONFIG.supportedLanguages.includes(language);
};

export const getAppEnvironment = () => {
  return RUNTIME_CONFIG.environment;
};

export const getApiUrl = (endpoint = '') => {
  const base = API_CONFIG.baseURL;
  const path = String(endpoint).replace(/^\/+/, '');

  if (!path) {
    return base;
  }

  return `${base.replace(/\/+$/, '')}/${path}`;
};

/* -------------------------------------------------------------------------- */
/* Default export                                                             */
/* -------------------------------------------------------------------------- */

export default APP_SETTINGS;
