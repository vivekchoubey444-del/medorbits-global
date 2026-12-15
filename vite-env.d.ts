
/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /vite-env.d.ts
 * Version: 3.3.0
 * Module: TypeScript Ambient Declarations
 *
 * PURPOSE
 *   Provide strongly typed Vite client environment variables and build constants.
 *
 * RUNTIME
 *   Browser | Vite
 *
 * CONFIGURATION
 *   vite.config.ts
 *   tsconfig.app.json
 *
 * SECURITY
 *   Only public VITE_-prefixed variables belong here.
 *   Never expose private credentials, API secrets, or server-side variables.
 * ============================================================================
 */

/// <reference types="vite/client" />

/* ============================================================================
 * 01. VITE ENVIRONMENT VARIABLES
 * ========================================================================== */

interface ImportMetaEnv {
  /** Vite execution mode and runtime flags. */
  readonly MODE: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly SSR: boolean;

  /** Application metadata. */
  readonly VITE_APP_NAME?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_APP_URL?: string;
  readonly VITE_APP_ENV?: "development" | "staging" | "production";

  /** Public API configuration. */
  readonly VITE_API_BASE_URL?: string;

  /** Client-side logging configuration. */
  readonly VITE_LOG_LEVEL?: "debug" | "info" | "warn" | "error";

  /** Public feature flags: environment values remain strings. */
  readonly VITE_PWA_ENABLED?: "true" | "false";
  readonly VITE_ANALYTICS_ENABLED?: "true" | "false";
  readonly VITE_MAINTENANCE_MODE?: "true" | "false";
  readonly VITE_REGISTRATION_ENABLED?: "true" | "false";

  /** Public analytics identifier only; never a private API secret. */
  readonly VITE_ANALYTICS_ID?: string;
}

/* ============================================================================
 * 02. IMPORT META DECLARATION
 * ========================================================================== */

/**
 * ImportMeta and ImportMeta.env are supplied by vite/client.
 * ImportMetaEnv above augments the existing Vite environment interface.
 */

/* ============================================================================
 * 03. GLOBAL BUILD CONSTANTS
 * ========================================================================== */

/** Application name injected by vite.config.ts. */
declare const __MEDORBITS_APP_NAME__: string;

/** Application version injected by vite.config.ts. */
declare const __MEDORBITS_VERSION__: string;

/** Build mode injected by vite.config.ts. */
declare const __MEDORBITS_BUILD_MODE__: string;

/* ============================================================================
 * 04. MODULE EXPORT
 * ========================================================================== */

/**
 * Global ambient declaration file.
 * Intentionally has no imports or exports.
 *
 * Keep this file in the TypeScript project's included declaration paths.
 * Define the corresponding build constants in vite.config.ts.
 */
