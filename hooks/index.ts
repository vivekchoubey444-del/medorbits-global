/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /hooks/index.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Central export entry point for frontend hooks.
 *
 * Guidelines:
 *   - Keep exports explicit.
 *   - Avoid duplicate export names.
 *   - Export only modules that exist.
 *   - Keep shared types and constants accessible.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* SHARED CONSTANTS                                                           */
/* -------------------------------------------------------------------------- */

export {
  API_CONSTANTS,
  AUTH_CONSTANTS,
  FORM_CONSTANTS,
  GENERAL_CONSTANTS,
  HTTP_STATUS,
  PAGINATION,
  QUERY_CONSTANTS,
  QUERY_KEYS,
  REALTIME_CONSTANTS,
  REQUEST_STATUS,
  SEARCH_CONSTANTS,
  STORAGE_KEYS,
  UPLOAD_CONSTANTS,
  WORKFLOW_STATUS,
} from './constants';

/* -------------------------------------------------------------------------- */
/* SHARED TYPES                                                               */
/* -------------------------------------------------------------------------- */

export type {
  HttpStatusCode,
  QueryKeyNamespace,
  RequestStatus,
  RequestStatusValue,
  WorkflowStatus,
} from './constants';

/* -------------------------------------------------------------------------- */
/* HOOK MODULES                                                               */
/* -------------------------------------------------------------------------- */

// Add explicit exports when the corresponding hook files are available.
//
// Examples:
//
// export { useAuth } from './useAuth';
// export { useDebounce } from './useDebounce';
// export { usePagination } from './usePagination';
// export { useWorkflow } from './useWorkflow';
// export { useWorkflowWebSocket } from './useWorkflowWebSocket';

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
