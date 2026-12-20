// =============================================================================
// MEDORBITS GLOBAL
// File: /apps/web/src/hooks/index.ts
// Version: 1.1.0
//
// Purpose:
//   Central export entry point for frontend hooks.
//
// Guidelines:
//   - Keep exports explicit.
//   - Avoid duplicate export names.
//   - Export only existing modules.
//   - Keep shared types and constants accessible.
// =============================================================================

// SHARED CONSTANTS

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
  normalizePagination,
} from './constants';

// SHARED TYPES

export type {
  AllowedDocumentMimeType,
  AllowedImageMimeType,
  HttpStatusCode,
  PaginationConfig,
  QueryKeyNamespace,
  RequestStatus,
  RequestStatusValue,
  StorageKey,
  WorkflowStatus,
} from './constants';

// HOOK MODULES
// Add exports only after the corresponding files exist.

// export { useAuth } from './useAuth';
// export { useDebounce } from './useDebounce';
// export { usePagination } from './usePagination';
// export { useWorkflow } from './useWorkflow';
// export { useWorkflowWebSocket } from './useWorkflowWebSocket';