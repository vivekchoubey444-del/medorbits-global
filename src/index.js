/**
 * MedOrbits -- Source Entry Point
 * File: /src/index.js
 *
 * Purpose:
 *   Exposes source-level service metadata and runtime diagnostics.
 *
 * Architecture:
 *   - Production HTTP server: repository root /server.js
 *   - Source entry point: /src/index.js
 *   - This module does not start the HTTP server.
 *
 * Runtime:
 *   - Node.js >= 22
 *   - ES modules
 */

const SERVICE_NAME = "MedOrbits";
const SOURCE_VERSION = "3.0.6";
const RUNTIME_REQUIREMENT = ">=22.0.0";

/**
 * Returns the current service name.
 *
 * @returns {string}
 */
export function getServiceName() {
  return SERVICE_NAME;
}

/**
 * Returns the source package version.
 *
 * @returns {string}
 */
export function getSourceVersion() {
  return SOURCE_VERSION;
}

/**
 * Returns the minimum supported Node.js runtime.
 *
 * @returns {string}
 */
export function getRuntimeRequirement() {
  return RUNTIME_REQUIREMENT;
}

/**
 * Returns runtime diagnostic information.
 *
 * @returns {{
 *   service: string,
 *   version: string,
 *   node: string,
 *   nodeMajor: number,
 *   environment: string,
 *   isProduction: boolean,
 *   runtimeSupported: boolean,
 *   runtimeRequirement: string
 * }}
 */
export function getRuntimeStatus() {
  const nodeVersion = process.versions.node;
  const nodeMajor = Number.parseInt(nodeVersion.split(".")[0], 10);
  const environment = process.env.NODE_ENV || "development";

  return {
    service: SERVICE_NAME,
    version: SOURCE_VERSION,
    node: process.version,
    nodeMajor,
    environment,
    isProduction: environment === "production",
    runtimeSupported: Number.isFinite(nodeMajor) && nodeMajor >= 22,
    runtimeRequirement: RUNTIME_REQUIREMENT
  };
}

/**
 * Source-level service metadata.
 *
 * This object is descriptive only. Importing this module does not
 * initialize the application or start its HTTP server.
 */
export const serviceMetadata = Object.freeze({
  serviceName: SERVICE_NAME,
  sourceVersion: SOURCE_VERSION,
  runtimeRequirement: RUNTIME_REQUIREMENT,
  serverEntry: "server.js",
  sourceEntry: "src/index.js",
  moduleType: "ESM"
});

/**
 * Backward-compatible named exports.
 */
export const serviceName = SERVICE_NAME;
export const sourceVersion = SOURCE_VERSION;
export const runtimeRequirement = RUNTIME_REQUIREMENT;

/**
 * Default source metadata export.
 */
const MedOrbits = Object.freeze({
  ...serviceMetadata,
  getServiceName,
  getSourceVersion,
  getRuntimeRequirement,
  getRuntimeStatus
});

export default MedOrbits;
