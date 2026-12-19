/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /hooks/types.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Shared type definitions for frontend hooks.
 *
 * Guidelines:
 *   - Keep hook contracts reusable.
 *   - Avoid framework-specific dependencies.
 *   - Keep API response types explicit.
 *   - Avoid using `any`.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* COMMON PRIMITIVES                                                          */
/* -------------------------------------------------------------------------- */

export type Identifier = string;

export type Nullable<T> = T | null;

export type Optional<T> = T | undefined;

export type Primitive =
  | string
  | number
  | boolean
  | null;

/* -------------------------------------------------------------------------- */
/* REQUEST AND ASYNC STATE                                                    */
/* -------------------------------------------------------------------------- */

export type AsyncStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

export interface AsyncState<T> {
  data: Nullable<T>;
  status: AsyncStatus;
  error: Nullable<HookError>;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
}

export interface HookError {
  name?: string;
  message: string;
  code?: string | number;
  status?: number;
  details?: unknown;
}

/* -------------------------------------------------------------------------- */
/* API REQUEST TYPES                                                          */
/* -------------------------------------------------------------------------- */

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

export interface ApiErrorResponse {
  success?: false;
  message?: string;
  error?: string;
  code?: string;
  details?: unknown;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
}

export type ApiResponse<T> =
  | ApiSuccessResponse<T>
  | ApiErrorResponse;

/* -------------------------------------------------------------------------- */
/* PAGINATION                                                                 */
/* -------------------------------------------------------------------------- */

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: SortOrder;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

/* -------------------------------------------------------------------------- */
/* SORTING                                                                    */
/* -------------------------------------------------------------------------- */

export type SortOrder = 'asc' | 'desc';

export interface SortConfig {
  field: string;
  order: SortOrder;
}

/* -------------------------------------------------------------------------- */
/* FILTERING                                                                   */
/* -------------------------------------------------------------------------- */

export type FilterValue =
  | Primitive
  | string[]
  | number[]
  | boolean[];

export type FilterParams = Record<string, FilterValue>;

export interface FilterState {
  filters: FilterParams;
  activeFilterCount: number;
  hasActiveFilters: boolean;
}

/* -------------------------------------------------------------------------- */
/* SEARCH                                                                     */
/* -------------------------------------------------------------------------- */

export interface SearchOptions {
  query: string;
  debounceMs?: number;
  minLength?: number;
  limit?: number;
}

export interface SearchResult<T> {
  items: T[];
  query: string;
  total: number;
}

/* -------------------------------------------------------------------------- */
/* FORM STATE                                                                 */
/* -------------------------------------------------------------------------- */

export type FormValues = Record<string, unknown>;

export type FormErrors = Record<string, string>;

export interface FormState<T extends FormValues = FormValues> {
  values: T;
  errors: FormErrors;
  isDirty: boolean;
  isValid: boolean;
  isSubmitting: boolean;
  isSubmitted: boolean;
}

export interface FieldState<T = unknown> {
  value: T;
  error?: string;
  touched: boolean;
  dirty: boolean;
}

/* -------------------------------------------------------------------------- */
/* WORKFLOW                                                                   */
/* -------------------------------------------------------------------------- */

export type WorkflowStatus =
  | 'draft'
  | 'pending'
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'approved'
  | 'rejected'
  | 'needs_correction'
  | 'completed'
  | 'cancelled';

export interface WorkflowItem {
  id: Identifier;
  status: WorkflowStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowTransition {
  from: WorkflowStatus;
  to: WorkflowStatus;
  allowed: boolean;
  reason?: string;
}

/* -------------------------------------------------------------------------- */
/* AUTHENTICATION                                                             */
/* -------------------------------------------------------------------------- */

export interface AuthUser {
  id: Identifier;
  name?: string;
  email?: string;
  role?: string;
}

export interface AuthState {
  user: Nullable<AuthUser>;
  isAuthenticated: boolean;
  isLoading: boolean;
}

/* -------------------------------------------------------------------------- */
/* REAL-TIME / WEBSOCKET                                                      */
/* -------------------------------------------------------------------------- */

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface RealtimeState {
  status: ConnectionStatus;
  isConnected: boolean;
  reconnectAttempts: number;
  error: Nullable<HookError>;
}

export interface RealtimeMessage<T = unknown> {
  event: string;
  data: T;
  timestamp?: string;
}

/* -------------------------------------------------------------------------- */
/* FILE UPLOAD                                                                */
/* -------------------------------------------------------------------------- */

export type UploadStatus =
  | 'idle'
  | 'uploading'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface UploadState {
  status: UploadStatus;
  progress: UploadProgress;
  error: Nullable<HookError>;
}

export interface UploadedFile {
  id: Identifier;
  name: string;
  mimeType: string;
  size: number;
  url?: string;
}

/* -------------------------------------------------------------------------- */
/* NOTIFICATIONS                                                              */
/* -------------------------------------------------------------------------- */

export type NotificationType =
  | 'info'
  | 'success'
  | 'warning'
  | 'error';

export interface HookNotification {
  id: Identifier;
  type: NotificationType;
  title: string;
  message?: string;
  createdAt?: string;
  read?: boolean;
}

/* -------------------------------------------------------------------------- */
/* DEBOUNCE AND THROTTLE                                                      */
/* -------------------------------------------------------------------------- */

export interface DebounceOptions {
  delayMs?: number;
  leading?: boolean;
  trailing?: boolean;
}

export interface ThrottleOptions {
  intervalMs?: number;
  leading?: boolean;
  trailing?: boolean;
}

/* -------------------------------------------------------------------------- */
/* QUERY AND CACHE                                                            */
/* -------------------------------------------------------------------------- */

export interface QueryOptions {
  enabled?: boolean;
  staleTimeMs?: number;
  cacheTimeMs?: number;
  retryCount?: number;
}

export interface QueryState<T> extends AsyncState<T> {
  isFetching: boolean;
  isStale: boolean;
}

/* -------------------------------------------------------------------------- */
/* EVENT HANDLERS                                                              */
/* -------------------------------------------------------------------------- */

export type Unsubscribe = () => void;

export type StateUpdater<T> =
  | T
  | ((previous: T) => T);

export type AsyncCallback<T = void> =
  () => Promise<T>;

/* -------------------------------------------------------------------------- */
/* END OF FILE                                                                */
/* -------------------------------------------------------------------------- */
