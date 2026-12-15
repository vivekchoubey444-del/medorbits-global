/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /worker-configuration.d.ts
 * Version: 3.1.0
 * Configuration Source: /wrangler.jsonc
 * Platform: Cloudflare Workers
 * Module System: ESM
 *
 * PURPOSE
 *   Centralized, strongly typed Cloudflare Worker environment declarations.
 *
 * ENVIRONMENTS
 *   - development
 *   - staging
 *   - production
 *
 * BINDINGS
 *   - Static Assets
 *   - Application Variables
 *
 * SECURITY
 *   - No hardcoded secrets or credentials.
 *   - No database or payment credentials.
 *   - No private signing keys.
 *
 * REGENERATION
 *   npx wrangler types worker-configuration.d.ts
 *
 * IMPORTANT
 *   Keep synchronized with wrangler.jsonc.
 *   Prefer Wrangler-generated binding declarations as the source of truth.
 * ============================================================================
 */

/// <reference types="@cloudflare/workers-types" />

/* ============================================================================
 * 01. APPLICATION ENVIRONMENT TYPES
 * ========================================================================== */

type MedOrbitsAppEnvironment =
  | "development"
  | "staging"
  | "production";

type MedOrbitsLogLevel =
  | "debug"
  | "info"
  | "warn"
  | "error";

type MedOrbitsBooleanString =
  | "true"
  | "false";

type MedOrbitsModuleSystem = "esm";

type MedOrbitsPlatform = "cloudflare-workers";

/* ============================================================================
 * 02. APPLICATION ENVIRONMENT BINDINGS
 * ========================================================================== */

/**
 * Wrangler vars are strings at runtime.
 * Boolean-like values must therefore use string literal types.
 *
 * Required properties must exist in every applicable Wrangler environment.
 * Optional properties may be omitted from environment-specific configuration.
 */

interface MedOrbitsApplicationBindings {
  /** vars.APP_NAME */
  APP_NAME: string;

  /** vars.APP_VERSION */
  APP_VERSION: string;

  /** vars.APP_ENV */
  APP_ENV: MedOrbitsAppEnvironment;

  /** vars.APP_PLATFORM */
  APP_PLATFORM: MedOrbitsPlatform;

  /** vars.APP_MODULE_SYSTEM */
  APP_MODULE_SYSTEM: MedOrbitsModuleSystem;

  /** vars.APP_LOG_LEVEL */
  APP_LOG_LEVEL: MedOrbitsLogLevel;

  /** vars.APP_TIMEZONE */
  APP_TIMEZONE: string;

  /** vars.APP_PUBLIC_URL */
  APP_PUBLIC_URL: string;

  /** vars.APP_API_PREFIX */
  APP_API_PREFIX: string;

  /** vars.APP_MAINTENANCE_MODE */
  APP_MAINTENANCE_MODE: MedOrbitsBooleanString;

  /** vars.APP_REGISTRATION_ENABLED */
  APP_REGISTRATION_ENABLED: MedOrbitsBooleanString;

  /** vars.APP_PWA_ENABLED */
  APP_PWA_ENABLED: MedOrbitsBooleanString;
}

/* ============================================================================
 * 03. CLOUDFLARE RESOURCE BINDINGS
 * ========================================================================== */

/**
 * Resource bindings must match their actual Wrangler configuration.
 *
 * ASSETS must be configured through the assets binding in wrangler.jsonc.
 */

interface MedOrbitsCloudflareBindings {
  /** Static Assets binding: assets.binding = "ASSETS". */
  ASSETS: Fetcher;
}

/* ============================================================================
 * 04. COMPLETE WORKER ENVIRONMENT
 * ========================================================================== */

interface MedOrbitsWorkerEnv
  extends MedOrbitsApplicationBindings,
    MedOrbitsCloudflareBindings {}

/* ============================================================================
 * 05. GLOBAL ENVIRONMENT DECLARATION
 * ========================================================================== */

/**
 * Provides the conventional Env type for Worker handlers.
 *
 * Example:
 *
 * export default {
 *   fetch(request: Request, env: Env, ctx: ExecutionContext) {
 *     return env.ASSETS.fetch(request);
 *   }
 * };
 */

declare global {
  interface Env extends MedOrbitsWorkerEnv {}
}

/* ============================================================================
 * 06. CLOUDFLARE NAMESPACE COMPATIBILITY
 * ========================================================================== */

/**
 * Provides Cloudflare.Env compatibility for application modules.
 */

declare namespace Cloudflare {
  interface Env extends MedOrbitsWorkerEnv {}
}

/* ============================================================================
 * 07. WORKER HANDLER TYPES
 * ========================================================================== */

/** Standard MedOrbits Worker fetch handler. */
type MedOrbitsWorkerHandler = (
  request: Request,
  env: Env,
  context: ExecutionContext
) => Response | Promise<Response>;

/** Standard scheduled Worker handler. */
type MedOrbitsScheduledHandler = (
  controller: ScheduledController,
  env: Env,
  context: ExecutionContext
) => void | Promise<void>;

/** Standard queue Worker handler. */
type MedOrbitsQueueHandler = (
  batch: MessageBatch,
  env: Env,
  context: ExecutionContext
) => void | Promise<void>;

/* ============================================================================
 * 08. WORKER MODULE EXPORTS
 * ========================================================================== */

/**
 * This file is an ambient declaration module.
 *
 * export {} enables declare global while keeping application interfaces
 * and type aliases available as module-scoped declarations.
 *
 * No runtime JavaScript is generated.
 */

export {};
