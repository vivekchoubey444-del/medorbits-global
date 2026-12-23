/**
 * =============================================================================
 * MEDORBITS GLOBAL -- SOURCE PUBLIC ENTRYPOINT
 * =============================================================================
 *
 * File: src/index.js
 * Version: 2.0.0
 * Policy: MO-SOURCE-ENTRYPOINT-002
 *
 * Runtime: Node.js >=22.19.0
 * Module system: ES Modules
 *
 * PURPOSE
 *   Provide a centralized public entrypoint for MedOrbits source modules.
 *
 * RESPONSIBILITIES
 *   - Export the Express application.
 *   - Export application-level constants and utilities.
 *   - Export HTTP server lifecycle functions.
 *   - Export server configuration utilities.
 *   - Expose lifecycle state constants.
 *   - Provide a stable import location for source consumers.
 *
 * NON-RESPONSIBILITIES
 *   - Starting the HTTP server automatically.
 *   - Opening network ports during import.
 *   - Installing process signal handlers automatically.
 *   - Initializing background workers.
 *   - Connecting to databases automatically.
 *   - Executing database migrations.
 *   - Loading environment files automatically.
 *
 * =============================================================================
 */

// =============================================================================
// 1. APPLICATION MODULE
// =============================================================================

export {
  app,
  API_PREFIX,
  SERVICE_NAME,
  normalizeApiPrefix,
  createHttpError,
} from './app.js';

/**
 * Default Express application export.
 *
 * Usage:
 *   import { defaultApp } from './src/index.js';
 */
export {
  default as defaultApp,
} from './app.js';

// =============================================================================
// 2. HTTP SERVER CONFIGURATION
// =============================================================================

export {
  DEFAULT_CONFIG,
  normalizeConfig,
  getServerConfig,
} from './server.js';

// =============================================================================
// 3. HTTP SERVER LIFECYCLE
// =============================================================================

export {
  SERVER_STATE,
  createHttpServer,
  startServer,
  closeHttpServer,
  shutdownServer,
  installShutdownHandlers,
} from './server.js';

/**
 * Default HTTP server startup function.
 *
 * Importing this function does not start the server.
 *
 * Usage:
 *   import { defaultServer } from './src/index.js';
 */
export {
  default as defaultServer,
} from './server.js';

// =============================================================================
// 4. END OF FILE
// =============================================================================
