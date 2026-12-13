/**
 * ============================================================================
 * MEDORBITS -- ADMIN ESLINT CONFIGURATION
 * ============================================================================
 *
 * File: admin/eslint.config.js
 * Version: 2.0.0
 * Module: ECMAScript Modules
 * Configuration: ESLint Flat Config
 *
 * PURPOSE
 *
 * Provides the Admin application with the central MedOrbits ESLint
 * configuration while preserving the repository-wide standards.
 *
 * DESIGN PRINCIPLES
 *
 * 1. Inherit the complete root ESLint configuration.
 * 2. Preserve the original configuration order.
 * 3. Avoid duplicate rule definitions.
 * 4. Use native ESM imports and exports.
 * 5. Reject invalid root configuration structures.
 * 6. Remain compatible with ESLint flat configuration.
 *
 * REQUIREMENTS
 *
 * - Node.js >= 22.13.0
 * - ESLint >= 10
 * - Root eslint.config.js
 * - package.json with "type": "module"
 *
 * ============================================================================
 */

import rootConfig from "../eslint.config.js";

/**
 * Admin configuration identity.
 *
 * This identifier is descriptive metadata and does not change
 * the inherited root rules.
 */
const CONFIG_NAME = "medorbits/admin";

/**
 * Validate the root flat configuration.
 *
 * ESLint flat configuration must be exported as an array.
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

  config.forEach((entry, index) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry)
    ) {
      throw new TypeError(
        `[${CONFIG_NAME}] Invalid flat configuration entry at index ${index}.`
      );
    }
  });

  return config;
}

/**
 * Validate and inherit the repository configuration.
 *
 * No root rules are removed, reordered, or silently replaced.
 */
const validatedRootConfig = validateRootConfig(rootConfig);

/**
 * Export Admin ESLint configuration.
 *
 * A new array is created to avoid modifying the root configuration array.
 * Individual configuration objects remain inherited without alteration.
 */
const adminConfig = [
  ...validatedRootConfig
];

export default adminConfig;
