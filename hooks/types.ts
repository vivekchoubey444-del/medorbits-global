/**
 * MedOrbits Global
 * File: hooks/types.ts
 *
 * Purpose:
 * Centralized shared contracts for React application hooks.
 */

export type ID = string;

export type Nullable<T> = T | null;

export type AsyncStatus =
  | "idle"
  | "loading"
  | "success"
  | "error";

export type ConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export type UserRole =
  | "super_admin"
  | "admin"
  | "counsellor"
  | "student"
  | "parent"
  | "institution"
  | "recruiter"
  | "guest";

export type WorkflowStatus =
  | "pending"
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export type AdmissionStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "documents_pending"
  | "approved"
  | "rejected"
  | "allotted"
  | "admitted"
  | "cancelled";

export interface ApiError {
  message: string;
  code?: string;
  status?: number;
  details?: unknown;
  timestamp?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  message?: string;
  error?: ApiError | null;
  metadata?: ResponseMetadata;
}

export interface ResponseMetadata {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
  requestId?: string;
}

export interface AsyncState<T> {
  data: T | null;
  status: AsyncStatus;
  loading: boolean;
  error: ApiError | null;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface SelectOption<T = string> {
  label: string;
  value: T;
  disabled?: boolean;
}

export interface UserIdentity {
  id: ID;
  email: string;
  name?: string;
  role: UserRole;
  isActive: boolean;
  emailVerified?: boolean;
  phoneVerified?: boolean;
}

export interface AuthState {
  user: UserIdentity | null;
  authenticated: boolean;
  loading: boolean;
  error: ApiError | null;
}

export interface WorkflowEvent<T = unknown> {
  id?: ID;
  type: string;
  workflowId: ID;
  executionId?: ID;
  timestamp: string;
  sequence?: number;
  payload?: T;
}

export interface WorkflowExecution {
  id: ID;
  workflowId: ID;
  status: WorkflowStatus;
  progress: number;
  startedAt?: string;
  completedAt?: string;
  error?: ApiError | null;
}

export interface WorkflowState {
  execution: WorkflowExecution | null;
  status: WorkflowStatus;
  progress: number;
  loading: boolean;
  error: ApiError | null;
}

export interface AdmissionApplication {
  id: ID;
  applicationNumber?: string;
  applicantId: ID;
  course: string;
  academicYear: string;
  status: AdmissionStatus;
  submittedAt?: string;
  updatedAt?: string;
}

export interface AdmissionEligibility {
  eligible: boolean | null;
  reasons: string[];
  warnings: string[];
  verificationStatus:
    | "verified"
    | "unverified"
    | "pending";
}

export interface CollegeSummary {
  id: ID;
  name: string;
  state: string;
  district?: string;
  institutionType?: string;
  courses?: string[];
  verified?: boolean;
}

export interface SeatMatrixEntry {
  id: ID;
  institutionId: ID;
  course: string;
  academicYear: string;
  quota: string;
  category: string;
  totalSeats: number | null;
  availableSeats: number | null;
  verificationStatus:
    | "verified"
    | "unverified"
    | "pending";
}

export interface FormState<T> {
  values: T;
  errors: Partial<Record<keyof T, string>>;
  touched: Partial<Record<keyof T, boolean>>;
  isDirty: boolean;
  isValid: boolean;
  isSubmitting: boolean;
}

export interface FileMetadata {
  id: ID;
  name: string;
  mimeType: string;
  size: number;
  uploadedAt?: string;
  status?:
    | "pending"
    | "uploading"
    | "uploaded"
    | "verified"
    | "rejected"
    | "failed";
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface PaymentRecord {
  id: ID;
  referenceId?: string;
  amount: number;
  currency: string;
  status:
    | "pending"
    | "processing"
    | "completed"
    | "failed"
    | "refunded";
  createdAt: string;
}

export interface NotificationRecord {
  id: ID;
  title: string;
  message: string;
  type:
    | "info"
    | "success"
    | "warning"
    | "error";
  read: boolean;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface WebSocketMessage<T = unknown> {
  id?: ID;
  type: string;
  timestamp?: string;
  payload?: T;
  workflowId?: ID;
  correlationId?: ID;
}

export interface HookError {
  message: string;
  code?: string;
  cause?: unknown;
  timestamp: string;
}

export interface HookOptions {
  enabled?: boolean;
  debug?: boolean;
}

export interface RetryOptions {
  retries?: number;
  delay?: number;
  maxDelay?: number;
  exponential?: boolean;
}

export interface SearchParams {
  query?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  filters?: Record<string, unknown>;
}

export interface FilterOption {
  field: string;
  value: unknown;
  operator?:
    | "equals"
    | "contains"
    | "startsWith"
    | "greaterThan"
    | "lessThan"
    | "in"
    | "between";
}

export interface SortOption {
  field: string;
  direction: "asc" | "desc";
}

export interface Timestamped {
  createdAt?: string;
  updatedAt?: string;
}

export interface Identifiable {
  id: ID;
}

export type Unsubscribe = () => void;

export type EventListener<T = unknown> = (
  event: T
) => void;

export type AsyncFunction<
  TArgs extends unknown[] = unknown[],
  TResult = unknown
> = (...args: TArgs) => Promise<TResult>;
