/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/auth.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized frontend authentication and authorization configuration.
 *
 * Security:
 *   - No private secrets or signing keys in frontend code.
 *   - Authentication and authorization are enforced by the backend.
 *   - Prefer secure, HttpOnly, SameSite cookies for session credentials.
 *   - Frontend role checks are for interface access, not security boundaries.
 * =============================================================================
 */

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const getBoolean = (value, fallback) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).toLowerCase() === 'true';
};

const getNumber = (value, fallback, minimum = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= minimum
    ? parsed
    : fallback;
};

// =============================================================================
// AUTHENTICATION PROVIDER
// =============================================================================

export const AUTH_PROVIDER = Object.freeze({
  type: 'backend-session',

  apiPrefix: '/auth',

  sessionEndpoint: '/auth/session',

  loginEndpoint: '/auth/login',

  logoutEndpoint: '/auth/logout',

  refreshEndpoint: '/auth/refresh',

  registrationEndpoint: '/auth/register',

  passwordResetEndpoint: '/auth/forgot-password',

  passwordUpdateEndpoint: '/auth/reset-password',

  emailVerificationEndpoint: '/auth/verify-email'
});

// =============================================================================
// AUTHENTICATION FEATURES
// =============================================================================

export const AUTH_FEATURES = Object.freeze({
  enabled: getBoolean(ENV.VITE_AUTH_ENABLED, true),

  registration: getBoolean(
    ENV.VITE_AUTH_REGISTRATION_ENABLED,
    true
  ),

  login: getBoolean(
    ENV.VITE_AUTH_LOGIN_ENABLED,
    true
  ),

  logout: true,

  sessionValidation: true,

  sessionRefresh: true,

  rememberMe: getBoolean(
    ENV.VITE_AUTH_REMEMBER_ME,
    true
  ),

  emailVerification: getBoolean(
    ENV.VITE_AUTH_EMAIL_VERIFICATION,
    true
  ),

  passwordReset: true,

  multiFactorAuthentication: getBoolean(
    ENV.VITE_AUTH_MFA_ENABLED,
    false
  ),

  socialLogin: getBoolean(
    ENV.VITE_AUTH_SOCIAL_LOGIN_ENABLED,
    false
  ),

  guestAccess: getBoolean(
    ENV.VITE_AUTH_GUEST_ACCESS,
    false
  )
});

// =============================================================================
// SESSION CONFIGURATION
// =============================================================================

export const SESSION_CONFIG = Object.freeze({
  strategy: 'http-only-cookie',

  cookie: Object.freeze({
    httpOnly: true,
    secure: ENV.PROD === true,
    sameSite: 'lax',
    path: '/',
    domain: undefined
  }),

  persistence: 'server-managed',

  rememberMe: Object.freeze({
    enabled: AUTH_FEATURES.rememberMe,
    default: false,
    maximumDays: getNumber(
      ENV.VITE_AUTH_REMEMBER_DAYS,
      30,
      1
    )
  }),

  validation: Object.freeze({
    enabled: true,
    validateOnApplicationStart: true,
    validateOnWindowFocus: true,
    validateOnRouteChange: true
  }),

  refresh: Object.freeze({
    enabled: true,
    refreshBeforeExpiry: true,
    retryOnUnauthorized: false
  }),

  logout: Object.freeze({
    clearApplicationState: true,
    redirectToLogin: true
  })
});

// =============================================================================
// TOKEN HANDLING POLICY
// =============================================================================

export const TOKEN_CONFIG = Object.freeze({
  storage: 'http-only-cookie',

  accessToken: Object.freeze({
    storage: 'server-managed',
    exposeToJavaScript: false
  }),

  refreshToken: Object.freeze({
    storage: 'server-managed',
    exposeToJavaScript: false
  }),

  authorizationHeader: false,

  allowLocalStorage: false,

  allowSessionStorage: false,

  allowUrlParameters: false
});

// =============================================================================
// USER ROLES
// =============================================================================

export const USER_ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',

  ADMIN: 'admin',

  ADMISSION_COUNSELLOR: 'admission_counsellor',

  COUNSELLOR: 'counsellor',

  RECRUITER: 'recruiter',

  STUDENT: 'student',

  PARENT: 'parent',

  INSTITUTION: 'institution',

  EMPLOYER: 'employer',

  GUEST: 'guest'
});

// =============================================================================
// ROLE GROUPS
// =============================================================================

export const ROLE_GROUPS = Object.freeze({
  ADMINISTRATORS: Object.freeze([
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.ADMIN
  ]),

  COUNSELLING_TEAM: Object.freeze([
    USER_ROLES.ADMISSION_COUNSELLOR,
    USER_ROLES.COUNSELLOR
  ]),

  CAREER_TEAM: Object.freeze([
    USER_ROLES.RECRUITER
  ]),

  STUDENT_USERS: Object.freeze([
    USER_ROLES.STUDENT,
    USER_ROLES.PARENT
  ]),

  ORGANIZATION_USERS: Object.freeze([
    USER_ROLES.INSTITUTION,
    USER_ROLES.EMPLOYER
  ]),

  PUBLIC_USERS: Object.freeze([
    USER_ROLES.GUEST
  ])
});

// =============================================================================
// PERMISSION IDENTIFIERS
//
// These identifiers are frontend permission contracts.
// The backend must independently enforce the corresponding permissions.
// =============================================================================

export const PERMISSIONS = Object.freeze({
  DASHBOARD_VIEW: 'dashboard:view',

  USER_VIEW: 'users:view',
  USER_CREATE: 'users:create',
  USER_UPDATE: 'users:update',
  USER_DELETE: 'users:delete',

  STUDENT_VIEW: 'students:view',
  STUDENT_CREATE: 'students:create',
  STUDENT_UPDATE: 'students:update',

  ADMISSION_VIEW: 'admissions:view',
  ADMISSION_CREATE: 'admissions:create',
  ADMISSION_UPDATE: 'admissions:update',
  ADMISSION_APPROVE: 'admissions:approve',

  COLLEGE_VIEW: 'colleges:view',
  COLLEGE_MANAGE: 'colleges:manage',

  DOCUMENT_VIEW: 'documents:view',
  DOCUMENT_UPLOAD: 'documents:upload',
  DOCUMENT_DELETE: 'documents:delete',

  COUNSELLING_VIEW: 'counselling:view',
  COUNSELLING_MANAGE: 'counselling:manage',

  JOB_VIEW: 'jobs:view',
  JOB_MANAGE: 'jobs:manage',

  RECRUITMENT_VIEW: 'recruitment:view',
  RECRUITMENT_MANAGE: 'recruitment:manage',

  SCHOLARSHIP_VIEW: 'scholarships:view',
  SCHOLARSHIP_MANAGE: 'scholarships:manage',

  REPORT_VIEW: 'reports:view',
  REPORT_EXPORT: 'reports:export',

  SETTINGS_VIEW: 'settings:view',
  SETTINGS_MANAGE: 'settings:manage'
});

// =============================================================================
// ROLE-PERMISSION MAP
// =============================================================================

export const ROLE_PERMISSIONS = Object.freeze({
  [USER_ROLES.SUPER_ADMIN]: Object.freeze(
    Object.values(PERMISSIONS)
  ),

  [USER_ROLES.ADMIN]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.USER_VIEW,
    PERMISSIONS.USER_CREATE,
    PERMISSIONS.USER_UPDATE,
    PERMISSIONS.STUDENT_VIEW,
    PERMISSIONS.STUDENT_CREATE,
    PERMISSIONS.STUDENT_UPDATE,
    PERMISSIONS.ADMISSION_VIEW,
    PERMISSIONS.ADMISSION_CREATE,
    PERMISSIONS.ADMISSION_UPDATE,
    PERMISSIONS.ADMISSION_APPROVE,
    PERMISSIONS.COLLEGE_VIEW,
    PERMISSIONS.COLLEGE_MANAGE,
    PERMISSIONS.DOCUMENT_VIEW,
    PERMISSIONS.DOCUMENT_UPLOAD,
    PERMISSIONS.DOCUMENT_DELETE,
    PERMISSIONS.COUNSELLING_VIEW,
    PERMISSIONS.COUNSELLING_MANAGE,
    PERMISSIONS.JOB_VIEW,
    PERMISSIONS.JOB_MANAGE,
    PERMISSIONS.RECRUITMENT_VIEW,
    PERMISSIONS.RECRUITMENT_MANAGE,
    PERMISSIONS.SCHOLARSHIP_VIEW,
    PERMISSIONS.SCHOLARSHIP_MANAGE,
    PERMISSIONS.REPORT_VIEW,
    PERMISSIONS.REPORT_EXPORT,
    PERMISSIONS.SETTINGS_VIEW,
    PERMISSIONS.SETTINGS_MANAGE
  ]),

  [USER_ROLES.ADMISSION_COUNSELLOR]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.STUDENT_VIEW,
    PERMISSIONS.STUDENT_UPDATE,
    PERMISSIONS.ADMISSION_VIEW,
    PERMISSIONS.ADMISSION_CREATE,
    PERMISSIONS.ADMISSION_UPDATE,
    PERMISSIONS.COLLEGE_VIEW,
    PERMISSIONS.DOCUMENT_VIEW,
    PERMISSIONS.DOCUMENT_UPLOAD,
    PERMISSIONS.COUNSELLING_VIEW,
    PERMISSIONS.COUNSELLING_MANAGE,
    PERMISSIONS.SCHOLARSHIP_VIEW
  ]),

  [USER_ROLES.COUNSELLOR]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.STUDENT_VIEW,
    PERMISSIONS.ADMISSION_VIEW,
    PERMISSIONS.COLLEGE_VIEW,
    PERMISSIONS.COUNSELLING_VIEW,
    PERMISSIONS.COUNSELLING_MANAGE,
    PERMISSIONS.SCHOLARSHIP_VIEW
  ]),

  [USER_ROLES.RECRUITER]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.JOB_VIEW,
    PERMISSIONS.JOB_MANAGE,
    PERMISSIONS.RECRUITMENT_VIEW,
    PERMISSIONS.RECRUITMENT_MANAGE
  ]),

  [USER_ROLES.STUDENT]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.ADMISSION_VIEW,
    PERMISSIONS.COLLEGE_VIEW,
    PERMISSIONS.DOCUMENT_VIEW,
    PERMISSIONS.DOCUMENT_UPLOAD,
    PERMISSIONS.SCHOLARSHIP_VIEW,
    PERMISSIONS.JOB_VIEW
  ]),

  [USER_ROLES.PARENT]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.ADMISSION_VIEW,
    PERMISSIONS.COLLEGE_VIEW,
    PERMISSIONS.SCHOLARSHIP_VIEW
  ]),

  [USER_ROLES.INSTITUTION]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.COLLEGE_VIEW,
    PERMISSIONS.ADMISSION_VIEW
  ]),

  [USER_ROLES.EMPLOYER]: Object.freeze([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.JOB_VIEW,
    PERMISSIONS.JOB_MANAGE,
    PERMISSIONS.RECRUITMENT_VIEW,
    PERMISSIONS.RECRUITMENT_MANAGE
  ]),

  [USER_ROLES.GUEST]: Object.freeze([])
});

// =============================================================================
// ROUTE ACCESS POLICY
//
// Route guards should use these declarations for frontend navigation.
// Backend authorization remains mandatory.
// =============================================================================

export const ROUTE_ACCESS = Object.freeze({
  public: Object.freeze([
    '/',
    '/about',
    '/courses',
    '/colleges',
    '/universities',
    '/admissions',
    '/scholarships',
    '/career',
    '/jobs',
    '/contact',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email'
  ]),

  authenticated: Object.freeze([
    '/dashboard',
    '/profile',
    '/settings',
    '/notifications'
  ]),

  student: Object.freeze([
    '/student',
    '/student/dashboard',
    '/student/applications',
    '/student/documents',
    '/student/scholarships'
  ]),

  counsellor: Object.freeze([
    '/counsellor',
    '/counsellor/dashboard',
    '/counsellor/students',
    '/counsellor/applications'
  ]),

  recruiter: Object.freeze([
    '/recruiter',
    '/recruiter/dashboard',
    '/recruiter/jobs',
    '/recruiter/applications'
  ]),

  institution: Object.freeze([
    '/institution',
    '/institution/dashboard',
    '/institution/profile'
  ]),

  employer: Object.freeze([
    '/employer',
    '/employer/dashboard',
    '/employer/jobs',
    '/employer/candidates'
  ]),

  admin: Object.freeze([
    '/admin',
    '/admin/dashboard',
    '/admin/users',
    '/admin/admissions',
    '/admin/reports',
    '/admin/settings'
  ])
});

// =============================================================================
// AUTHENTICATION VALIDATION
// =============================================================================

export const AUTH_VALIDATION = Object.freeze({
  email: Object.freeze({
    required: true,
    maxLength: 254,
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  }),

  password: Object.freeze({
    required: true,
    minLength: 8,
    maxLength: 128
  }),

  name: Object.freeze({
    required: true,
    minLength: 2,
    maxLength: 100
  }),

  phone: Object.freeze({
    required: false,
    minLength: 7,
    maxLength: 20
  })
});

// =============================================================================
// ACCOUNT SECURITY POLICY
// =============================================================================

export const AUTH_SECURITY = Object.freeze({
  enforceEmailVerification: AUTH_FEATURES.emailVerification,

  requireStrongPassword: true,

  allowMultipleSessions: true,

  exposeSensitiveUserFields: false,

  exposeTokenValues: false,

  logPasswords: false,

  logTokens: false,

  logSessionCookies: false,

  requireBackendAuthorization: true
});

// =============================================================================
// AUTHENTICATION MESSAGES
// =============================================================================

export const AUTH_MESSAGES = Object.freeze({
  loginRequired: 'Please sign in to continue.',

  loginSuccess: 'You have successfully signed in.',

  logoutSuccess: 'You have successfully signed out.',

  invalidCredentials: 'Invalid email or password.',

  sessionExpired: 'Your session has expired. Please sign in again.',

  accessDenied: 'You do not have permission to access this resource.',

  accountDisabled: 'Your account is currently disabled.',

  emailVerificationRequired: 'Please verify your email address.',

  passwordResetSent: 'If the account exists, password reset instructions have been sent.',

  registrationSuccess: 'Your account has been created successfully.',

  networkError: 'Unable to connect. Please try again.'
});

// =============================================================================
// AUTHENTICATION UTILITIES
// =============================================================================

export const normalizeRole = (role) => {
  if (typeof role !== 'string') {
    return null;
  }

  const normalized = role.trim().toLowerCase();

  return Object.values(USER_ROLES).includes(normalized)
    ? normalized
    : null;
};

export const isKnownRole = (role) => {
  return normalizeRole(role) !== null;
};

export const hasPermission = (role, permission) => {
  const normalizedRole = normalizeRole(role);

  if (!normalizedRole || typeof permission !== 'string') {
    return false;
  }

  return ROLE_PERMISSIONS[normalizedRole]?.includes(permission) ?? false;
};

export const hasAnyPermission = (role, permissions = []) => {
  if (!Array.isArray(permissions)) {
    return false;
  }

  return permissions.some((permission) =>
    hasPermission(role, permission)
  );
};

export const hasAllPermissions = (role, permissions = []) => {
  if (!Array.isArray(permissions)) {
    return false;
  }

  return permissions.every((permission) =>
    hasPermission(role, permission)
  );
};

export const isRoutePublic = (path) => {
  return ROUTE_ACCESS.public.includes(path);
};

export const getRoleRoutes = (role) => {
  const normalizedRole = normalizeRole(role);

  if (!normalizedRole) {
    return [];
  }

  const routeMap = {
    [USER_ROLES.SUPER_ADMIN]: [
      ...ROUTE_ACCESS.admin
    ],

    [USER_ROLES.ADMIN]: [
      ...ROUTE_ACCESS.admin
    ],

    [USER_ROLES.ADMISSION_COUNSELLOR]: [
      ...ROUTE_ACCESS.counsellor
    ],

    [USER_ROLES.COUNSELLOR]: [
      ...ROUTE_ACCESS.counsellor
    ],

    [USER_ROLES.RECRUITER]: [
      ...ROUTE_ACCESS.recruiter
    ],

    [USER_ROLES.STUDENT]: [
      ...ROUTE_ACCESS.student
    ],

    [USER_ROLES.PARENT]: [
      ...ROUTE_ACCESS.student
    ],

    [USER_ROLES.INSTITUTION]: [
      ...ROUTE_ACCESS.institution
    ],

    [USER_ROLES.EMPLOYER]: [
      ...ROUTE_ACCESS.employer
    ],

    [USER_ROLES.GUEST]: []
  };

  return routeMap[normalizedRole] ?? [];
};

// =============================================================================
// COMPLETE AUTH CONFIGURATION
// =============================================================================

export const AUTH_CONFIG = Object.freeze({
  provider: AUTH_PROVIDER,
  features: AUTH_FEATURES,
  session: SESSION_CONFIG,
  tokens: TOKEN_CONFIG,
  roles: USER_ROLES,
  roleGroups: ROLE_GROUPS,
  permissions: PERMISSIONS,
  rolePermissions: ROLE_PERMISSIONS,
  routes: ROUTE_ACCESS,
  validation: AUTH_VALIDATION,
  security: AUTH_SECURITY,
  messages: AUTH_MESSAGES
});

export default AUTH_CONFIG;
