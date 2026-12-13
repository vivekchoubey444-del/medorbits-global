import rootConfig from "../eslint.config.js";

/**
 * MedOrbits App ESLint Configuration
 *
 * Purpose:
 *   Inherits the repository-wide ESLint flat configuration
 *   for the application layer.
 *
 * Configuration:
 *   - Reuses root ESLint rules.
 *   - Maintains consistent code-quality standards.
 *   - Uses ECMAScript module syntax.
 *   - Compatible with ESLint flat configuration.
 *
 * Requirements:
 *   - Root /eslint.config.js must exist.
 *   - package.json must declare "type": "module".
 */

export default [
  ...rootConfig,
];
