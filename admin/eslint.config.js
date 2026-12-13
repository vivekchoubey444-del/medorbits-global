/**
 * ============================================================================
 * MEDORBITS GLOBAL -- ADMIN ESLINT CONFIGURATION
 * ============================================================================
 *
 * File: admin/eslint.config.js
 * Version: 3.0.0
 * Policy: MO-ADMIN-ESLINT-001
 *
 * MODULE
 *   ECMAScript Modules (ESM)
 *
 * CONFIGURATION
 *   ESLint Flat Config
 *
 * PURPOSE
 *   Inherit the complete repository-wide ESLint configuration for the
 *   Admin application without duplicating, removing, or overriding rules.
 *
 * DESIGN PRINCIPLES
 *   1. Inherit the complete root ESLint configuration.
 *   2. Preserve original configuration order.
 *   3. Avoid duplicate rule definitions.
 *   4. Use native ESM imports and exports.
 *   5. Reject invalid root configuration structures.
 *   6. Preserve root configuration objects without mutation.
 *   7. Remain compatible with ESLint flat configuration.
 *
 * REQUIREMENTS
 *   - Node.js >= 22.13.0
 *   - ESLint >= 10
 *   - Root eslint.config.js
 *   - package.json with "type": "module"
 *
 * ============================================================================
 */

import rootConfig from "../eslint.config.js";

/**
 * Configuration identity.
 *
 * Descriptive metadata used in validation errors.
 */
const CONFIG_NAME = "medorbits/admin";

/**
 * Validate an individual flat configuration entry.
 *
 * @param {unknown} entry
 * @param {number} index
 * @returns {object}
 */
function validateConfigEntry(entry, index) {
  if (
    entry === null ||
    typeof entry !== "object" ||
    Array.isArray(entry)
  ) {
    throw new TypeError(
      `[${CONFIG_NAME}] Invalid flat configuration entry at index ${index}.`
    );
  }

  return entry;
}

/**
 * Validate the root ESLint flat configuration.
 *
 * ESLint flat configuration must be an array of configuration objects.
 *
 * @param {unknown} config
 * @returns {object[]}
 */
function validateRootConfig(config) {
  if (!Array.isArray(config)) {
    throw new TypeError(
      `[${CONFIG_NAME}] Root eslint.config.js must export an array.`
    );
  }

  if (config.length === 0) {
    throw new Error(
      `[${CONFIG_NAME}] Root ESLint configuration is empty.`
    );
  }

  config.forEach(validateConfigEntry);

  return config;
}

/**
 * Validate and inherit repository-wide configuration.
 *
 * The original root array is never modified.
 * Its configuration objects are preserved by reference.
 */
const validatedRootConfig = validateRootConfig(rootConfig);

/**
 * Admin ESLint flat configuration.
 *
 * The spread operation creates an independent array while preserving
 * the original order and contents of the root configuration.
 */
const adminConfig = [
  ...validatedRootConfig
];

/**
 * Export the Admin configuration.
 */
export default adminConfig;

/**
 * ============================================================================
 * END OF MEDORBITS ADMIN ESLINT CONFIGURATION
 * ============================================================================
 */
