/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /vite-env.d.ts
 * Version: 3.2.2
 * Module: TypeScript Declaration
 *
 * PURPOSE
 *   Define strongly typed Vite client environment variables.
 *
 * RUNTIME
 *   Browser
 *
 * CONFIGURATION
 *   vite.config.ts
 *   tsconfig.app.json
 *
 * SECURITY
 *   Only VITE_-prefixed variables are exposed to browser code.
 *   Never declare private credentials or server-side secrets here.
 * ============================================================================
 */

/// <reference types="vite/client" />

/**
 * ============================================================================
 * 01. VITE ENVIRONMENT VARIABLES
 * ============================================================================
 */

interface ImportMetaEnv {
  /**
   * Current Vite execution mode.
   */
  readonly MODE: string;

  /**
   * Development mode indicator.
   */
  readonly DEV: boolean;

  /**
   * Production mode indicator.
   */
  readonly PROD: boolean;

  /**
   * Server-side rendering indicator.
   */
  readonly SSR: boolean;

  /**
   * MedOrbits application version.
   */
  readonly VITE_APP_VERSION?: string;

  /**
   * Public API base URL.
   *
   * Example:
   *   https://api.medorbits.in
   */
  readonly VITE_API_BASE_URL?: string;

  /**
   * Public application URL.
   */
  readonly VITE_APP_URL?: string;

  /**
   * Public application name.
   */
  readonly VITE_APP_NAME?: string;

  /**
   * Public application environment.
   */
  readonly VITE_APP_ENV?: "development" | "staging" | "production";

  /**
   * Public logging configuration.
   */
  readonly VITE_LOG_LEVEL?: "debug" | "info" | "warn" | "error";

  /**
   * Public feature availability flags.
   *
   * Environment values are strings.
   */
  readonly VITE_PWA_ENABLED?: "true" | "false";

  readonly VITE_ANALYTICS_ENABLED?: "true" | "false";

  readonly VITE_MAINTENANCE_MODE?: "true" | "false";

  readonly VITE_REGISTRATION_ENABLED?: "true" | "false";

  /**
   * Optional public analytics identifier.
   *
   * Never use this field for a private analytics API secret.
   */
  readonly VITE_ANALYTICS_ID?: string;
}

/**
 * ============================================================================
 * 02. IMPORT META DECLARATION
 * ============================================================================
 */

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/**
 * ============================================================================
 * 03. OPTIONAL GLOBAL BUILD CONSTANTS
 * ============================================================================
 *
 * These declarations correspond to the constants defined in vite.config.ts.
 */

declare const __MEDORBITS_APP_NAME__: string;

declare const __MEDORBITS_VERSION__: string;

declare const __MEDORBITS_BUILD_MODE__: string;

/**
 * ============================================================================
 * 04. MODULE EXPORT
 * ============================================================================
 *
 * Intentionally omitted.
 *
 * This is a global ambient declaration file.
 * Do not add export {} unless the declarations are moved inside declare global.
 * ============================================================================
 */
