/**
 * MedOrbits -- Public API Exports
 * File: /src/exports.js
 *
 * Purpose:
 *   Centralized public exports for the MedOrbits source package.
 *
 * Important:
 *   - Does not start the production HTTP server.
 *   - Does not initialize database connections.
 *   - Does not load environment variables.
 *   - Only exports modules that currently exist.
 */

// ============================================================
// CORE SERVICE METADATA
// ============================================================

export {
  serviceName,
  sourceVersion,
  runtimeRequirement,
  serviceMetadata,
  getServiceName,
  getSourceVersion,
  getRuntimeRequirement,
  getRuntimeStatus
} from "./index.js";

export { default as MedOrbits } from "./index.js";

// ============================================================
// PUBLIC API VERSION
// ============================================================

export const API_VERSION = "v1";

export const PUBLIC_API_METADATA = Object.freeze({
  name: "MedOrbits",
  apiVersion: API_VERSION,
  moduleType: "ESM",
  entryPoint: "src/exports.js",
  serverEntry: "server.js"
});

// ============================================================
// FUTURE MODULE EXPORTS
// ============================================================
//
// Add exports only after the corresponding modules exist.
//
// Example:
// export { createLogger } from "./utils/logger.js";
// export { validateEnvironment } from "./config/validator.js";
// export { connectDatabase } from "./database/connection.js";
//
// Avoid wildcard exports from internal modules because they can
// unintentionally expose private implementation details.

// ============================================================
// DEFAULT PUBLIC API
// ============================================================

import MedOrbits from "./index.js";

const PublicAPI = Object.freeze({
  ...MedOrbits,
  API_VERSION,
  PUBLIC_API_METADATA
});

export default PublicAPI;
