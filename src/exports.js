/**
 * =============================================================================
 * MEDORBITS -- CENTRAL EXPORT REGISTRY
 * =============================================================================
 *
 * File: src/exports.js
 * Version: 1.0.0
 *
 * Runtime: Node.js >= 22
 * Module system: ES Modules
 *
 * PURPOSE
 *   Centralize approved public exports from the MedOrbits source layer.
 *
 * DESIGN RULES
 *   - Export only stable, intentionally public interfaces.
 *   - Avoid wildcard exports that can create naming collisions.
 *   - Do not initialize services or infrastructure during import.
 *   - Do not expose secrets, credentials, or private configuration.
 *   - Keep internal implementation modules private by default.
 *
 * IMPORTANT
 *   Add an export only after confirming that its target module exists
 *   and provides the named export.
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
} from './app.js';

// =============================================================================
// HTTP SERVER LIFECYCLE
// =============================================================================

export {
  SERVER_STATE,
  createHttpServer,
  startServer,
  closeHttpServer,
  shutdownServer,
  installShutdownHandlers,
  getServerConfig,
} from './server.js';

// =============================================================================
// DOMAIN EXPORTS
// =============================================================================
//
// Add explicitly approved domain exports here after their modules and
// public interfaces have been implemented.
//
// Examples:
//
// export { createUserService } from './services/user.service.js';
// export { createCollegeService } from './services/college.service.js';
// export { createAdmissionService } from './services/admission.service.js';
// export { createApplicationService } from './services/application.service.js';
// export { createPaymentService } from './services/payment.service.js';
// export { createNotificationService } from './services/notification.service.js';
//
// =============================================================================
// END OF FILE
// =============================================================================
