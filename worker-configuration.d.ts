/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /worker-configuration.d.ts
 * Version: 3.2.2
 * Module: TypeScript Declaration
 * Platform: Cloudflare Workers
 *
 * PURPOSE
 *   Define type-safe Cloudflare Worker environment bindings.
 *
 * SOURCE OF CONFIGURATION
 *   wrangler.jsonc
 *
 * MAINTENANCE
 *   Regenerate Cloudflare binding declarations whenever Wrangler bindings,
 *   variables, secrets, resources or compatibility settings change.
 *
 * GENERATION
 *   npx wrangler types worker-configuration.d.ts
 * ============================================================================
 */

/// <reference types="@cloudflare/workers-types" />

/**
 * ============================================================================
 * MEDORBITS APPLICATION ENVIRONMENT
 * ============================================================================
 */

type MedOrbitsAppEnvironment =
  | "development"
  | "staging"
  | "production";

/**
 * ============================================================================
 * CLOUDFLARE WORKER ENVIRONMENT BINDINGS
 * ============================================================================
 *
 * Keep synchronized with wrangler.jsonc.
 *
 * Secrets should be declared here only when their names are known.
 * Cloudflare secret values must never be hardcoded in this file.
 */

interface MedOrbitsWorkerEnv {
  /**
   * Cloudflare Static Assets binding.
   *
   * Wrangler:
   *   assets.binding = "ASSETS"
   */
  ASSETS: Fetcher;

  /**
   * Application name.
   *
   * Wrangler:
   *   vars.APP_NAME
   */
  APP_NAME: string;

  /**
   * Application release version.
   *
   * Wrangler:
   *   vars.APP_VERSION
   */
  APP_VERSION: string;

  /**
   * Application environment.
   *
   * Wrangler:
   *   vars.APP_ENV
   */
  APP_ENV: MedOrbitsAppEnvironment;

  /**
   * Hosting platform identifier.
   *
   * Wrangler:
   *   vars.APP_PLATFORM
   */
  APP_PLATFORM: "cloudflare-workers";
}

/**
 * ============================================================================
 * GLOBAL ENVIRONMENT DECLARATION
 * ============================================================================
 *
 * Makes Env available throughout the TypeScript project.
 */

declare global {
  interface Env extends MedOrbitsWorkerEnv {}
}

/**
 * ============================================================================
 * CLOUDFLARE NAMESPACE COMPATIBILITY
 * ============================================================================
 *
 * Supports code that references Cloudflare.Env.
 */

declare namespace Cloudflare {
  interface Env extends MedOrbitsWorkerEnv {}
}

/**
 * ============================================================================
 * CLOUDFLARE EXECUTION CONTEXT
 * ============================================================================
 *
 * Use the Cloudflare Workers runtime's ExecutionContext type directly.
 * This file intentionally does not redefine platform runtime interfaces.
 * ============================================================================
 */

export {};
