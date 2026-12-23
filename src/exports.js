/**
 * =============================================================================
 * MEDORBITS GLOBAL -- CENTRAL PUBLIC EXPORT REGISTRY
 * =============================================================================
 *
 * File: src/exports.js
 * Version: 2.0.0
 * Policy: MO-EXPORT-REGISTRY-002
 *
 * Runtime: Node.js >=22.19.0
 * Module system: ES Modules
 *
 * PURPOSE
 *   Centralize approved public exports from the MedOrbits source layer.
 *
 * DESIGN PRINCIPLES
 *   - Export only stable, intentionally public interfaces.
 *   - Use explicit named exports.
 *   - Avoid wildcard exports and naming collisions.
 *   - Keep internal implementation modules private.
 *   - Avoid exposing secrets or private configuration.
 *   - Avoid automatic infrastructure initialization.
 *   - Maintain predictable module import behavior.
 *
 * IMPORTANT
 *   Every export target and named export must exist.
 *   Domain exports must be added only after implementation.
 *
 * =============================================================================
 */

// =============================================================================
// 1. APPLICATION EXPORTS
// =============================================================================

export {
  app,
  API_PREFIX,
  SERVICE_NAME,
  normalizeApiPrefix,
  createHttpError
} from './app.js';

// =============================================================================
// 2. HTTP SERVER CONFIGURATION
// =============================================================================

export {
  DEFAULT_CONFIG,
  normalizeConfig,
  getServerConfig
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
  installShutdownHandlers
} from './server.js';

// =============================================================================
// 4. DOMAIN SERVICE EXPORTS
// =============================================================================
//
// Add exports only after confirming that the target files and named exports
// exist.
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
// 5. REPOSITORY EXPORTS
// =============================================================================
//
// Examples:
//
// export { createUserRepository } from './repositories/user.repository.js';
// export { createCollegeRepository } from './repositories/college.repository.js';
//
// =============================================================================
// 6. VALIDATION EXPORTS
// =============================================================================
//
// Examples:
//
// export { validateUser } from './validators/user.validator.js';
// export { validateApplication } from './validators/application.validator.js';
//
// =============================================================================
// 7. UTILITY EXPORTS
// =============================================================================
//
// Examples:
//
// export { createLogger } from './utils/logger.js';
// export { normalizeEmail } from './utils/email.js';
//
// =============================================================================
// 8. END OF FILE
// =============================================================================
