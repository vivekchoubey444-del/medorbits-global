/**
 * MedOrbits -- Cloudflare Worker Environment Types
 * File: /worker-configuration.d.ts
 * Version: 3.0.8
 *
 * Purpose:
 *   Define type-safe Cloudflare Worker environment bindings.
 *
 * Source of configuration:
 *   wrangler.jsonc
 *
 * Important:
 *   This is a maintained baseline declaration.
 *   Regenerate Cloudflare binding types after changing Wrangler
 *   configuration or adding/removing Worker bindings.
 */

// Cloudflare Workers runtime type definitions.
/// <reference types="@cloudflare/workers-types" />

/**
 * Application environment values.
 */
type MedOrbitsAppEnvironment =
  | "development"
  | "staging"
  | "production";

/**
 * Cloudflare Worker environment bindings.
 *
 * Keep this interface synchronized with wrangler.jsonc.
 */
interface Env {
  /**
   * Cloudflare Static Assets binding.
   *
   * Wrangler binding:
   *   assets.binding = "ASSETS"
   */
  ASSETS: Fetcher;

  /**
   * Application name.
   *
   * Wrangler variable:
   *   APP_NAME
   */
  APP_NAME: string;

  /**
   * Application release version.
   *
   * Wrangler variable:
   *   APP_VERSION
   */
  APP_VERSION: string;

  /**
   * Runtime environment.
   *
   * Wrangler variable:
   *   APP_ENV
   */
  APP_ENV: MedOrbitsAppEnvironment;

  /**
   * Hosting platform identifier.
   *
   * Wrangler variable:
   *   APP_PLATFORM
   */
  APP_PLATFORM: "cloudflare-workers";
}

/**
 * Cloudflare's generated environment namespace.
 *
 * Allows compatibility with code using Cloudflare.Env.
 */
declare namespace Cloudflare {
  interface Env extends globalThis.Env {}
}

export {};
