/**
 * =============================================================================
 * MEDORBITS -- SOURCE ENTRYPOINT
 * =============================================================================
 *
 * File: src/index.js
 * Version: 1.0.0
 *
 * Runtime: Node.js >= 22
 * Module system: ES Modules
 *
 * PURPOSE
 *   Provide a centralized public entrypoint for MedOrbits source modules.
 *
 * RESPONSIBILITIES
 *   - Export the Express application.
 *   - Export HTTP server lifecycle functions.
 *   - Export server configuration utilities.
 *   - Expose application-level constants.
 *   - Provide a stable import location for other modules.
 *
 * NON-RESPONSIBILITIES
 *   - Starting the HTTP server automatically.
 *   - Opening network ports during import.
 *   - Initializing background workers.
 *   - Connecting to databases automatically.
 *   - Executing database migrations.
 *
 * =============================================================================
 */

// =============================================================================
// APPLICATION
// =============================================================================

export {
  app,
  API_PREFIX,
  SERVICE_NAME,
  normalizeApiPrefix,
  createHttpError,
} from './app.js';

export { default as defaultApp } from './app.js';

// =============================================================================
// HTTP SERVER
// =============================================================================

export {
  DEFAULT_CONFIG,
  SERVER_STATE,
  createHttpServer,
  startServer,
  closeHttpServer,
  shutdownServer,
  installShutdownHandlers,
  getServerConfig,
} from './server.js';

export { default as defaultServer } from './server.js';

// =============================================================================
// END OF FILE
// =============================================================================
