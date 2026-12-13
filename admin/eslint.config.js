import rootConfig from "../eslint.config.js";

/**
 * MedOrbits Admin ESLint Configuration
 *
 * Purpose:
 *   Extends the repository-wide ESLint flat configuration
 *   for the Admin application.
 *
 * Configuration:
 *   - Inherits all root ESLint rules.
 *   - Preserves the root configuration order.
 *   - Uses native ECMAScript module syntax.
 *   - Avoids deprecated .eslintrc configuration format.
 *
 * Requirements:
 *   - Root /eslint.config.js must exist.
 *   - package.json must declare "type": "module".
 */

export default [
  ...rootConfig,
];
