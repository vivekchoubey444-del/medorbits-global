/**
 * =============================================================================
 * MEDORBITS GLOBAL | CENTRAL AUTHENTICATION & AUTHORIZATION ENGINE
 * =============================================================================
 *
 * File: apps/api/_lib/auth.js
 * Version: 3.0.0
 * Policy: MO-AUTH-001
 *
 * Runtime:
 *   Node.js >=22.13.0
 *   ECMAScript Modules
 *
 * Purpose:
 *   Centralized authentication and authorization for MedOrbits API endpoints.
 *
 * Security capabilities:
 *   - Bearer-token extraction and validation.
 *   - Delegated cryptographic token verification.
 *   - Issuer, audience, expiration and not-before validation.
 *   - Principal resolution and account-state validation.
 *   - Optional authentication.
 *   - Role-based access control (RBAC).
 *   - Permission-based access control.
 *   - Resource ownership enforcement.
 *   - Authentication context attachment.
 *   - Secure, non-disclosing error responses.
 *   - Serverless-compatible request and response handling.
 *
 * IMPORTANT:
 *   This module does not issue tokens, implement login, hash passwords,
 *   or provide a custom JWT cryptographic implementation.
 *
 *   The application must supply a trusted verifyAccessToken function.
 *
 * =============================================================================
 */

import {
  timingSafeEqual,
} from "node:crypto";

import {
  createLogger,
} from "./logger.js";

/**
 * =============================================================================
 * 1. CONSTANTS
 * =============================================================================
 */

const POLICY = "MO-AUTH-001";

const DEFAULTS = Object.freeze({
  clockToleranceSeconds: 5,
  authorizationHeader: "authorization",
  bearerScheme: "Bearer",
  maxTokenLength: 16_384,
  maxSubjectLength: 256,
  maxRoleLength: 128,
  maxPermissionLength: 256,
});

const HTTP_STATUS = Object.freeze({
  OK: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  INTERNAL_SERVER_ERROR: 500,
});

const ERROR_CODES = Object.freeze({
  MISSING_CREDENTIALS: "AUTHENTICATION_REQUIRED",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  EXPIRED_CREDENTIALS: "TOKEN_EXPIRED",
  INVALID_CLAIMS: "INVALID_TOKEN_CLAIMS",
  INACTIVE_ACCOUNT: "ACCOUNT_INACTIVE",
  FORBIDDEN: "ACCESS_FORBIDDEN",
  INVALID_CONFIGURATION: "AUTH_CONFIGURATION_ERROR",
  INTERNAL_ERROR: "AUTHENTICATION_ERROR",
});

const ROLE_PATTERN = /^[a-zA-Z0-9:_-]{1,128}$/;
const PERMISSION_PATTERN = /^[a-zA-Z0-9:._-]{1,256}$/;

const FORBIDDEN_PROPERTY_NAMES = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/**
 * =============================================================================
 * 2. LOGGER
 * =============================================================================
 *
 * Logger is deliberately loaded through the shared application logger.
 * The logger must redact secrets and must not serialize bearer tokens.
 *
 * If the shared logger is not implemented yet, create it before importing
 * this module. This keeps security logging centralized.
 *
 * =============================================================================
 */

const logger = createLogger({
  component: "authentication",
  policy: POLICY,
});

/**
 * =============================================================================
 * 3. AUTHENTICATION ERROR
 * =============================================================================
 */

export class AuthenticationError extends Error {
  constructor(
    message,
    {
      code = ERROR_CODES.INVALID_CREDENTIALS,
      statusCode = HTTP_STATUS.UNAUTHORIZED,
      expose = true,
    } = {},
  ) {
    super(message);

    this.name = "AuthenticationError";
    this.code = code;
    this.statusCode = statusCode;
    this.expose = expose;

    Error.captureStackTrace?.(this, AuthenticationError);
  }
}

/**
 * =============================================================================
 * 4. AUTHORIZATION ERROR
 * =============================================================================
 */

export class AuthorizationError extends Error {
  constructor(
    message = "You are not authorized to perform this operation.",
  ) {
    super(message);

    this.name = "AuthorizationError";
    this.code = ERROR_CODES.FORBIDDEN;
    this.statusCode = HTTP_STATUS.FORBIDDEN;
    this.expose = true;

    Error.captureStackTrace?.(this, AuthorizationError);
  }
}

/**
 * =============================================================================
 * 5. CONFIGURATION ERROR
 * =============================================================================
 */

export class AuthConfigurationError extends Error {
  constructor(message) {
    super(message);

    this.name = "AuthConfigurationError";
    this.code = ERROR_CODES.INVALID_CONFIGURATION;
    this.statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR;
    this.expose = false;

    Error.captureStackTrace?.(this, AuthConfigurationError);
  }
}

/**
 * =============================================================================
 * 6. BASIC VALIDATION HELPERS
 * =============================================================================
 */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function isNonEmptyString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function normalizeString(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return [
    ...new Set(
      value
        .filter(isNonEmptyString)
        .map((item) => item.trim()),
    ),
  ];
}

function isValidRole(role) {
  return (
    typeof role === "string" &&
    ROLE_PATTERN.test(role)
  );
}

function isValidPermission(permission) {
  return (
    typeof permission === "string" &&
    PERMISSION_PATTERN.test(permission)
  );
}

/**
 * =============================================================================
 * 7. CONSTANT-TIME STRING COMPARISON
 * =============================================================================
 *
 * This helper is intended for equal-length secret comparisons.
 * It does not replace a password hashing algorithm.
 *
 * =============================================================================
 */

export function safeStringEqual(left, right) {
  if (
    typeof left !== "string" ||
    typeof right !== "string"
  ) {
    return false;
  }

  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

/**
 * =============================================================================
 * 8. HEADER EXTRACTION
 * =============================================================================
 */

function getHeader(request, name) {
  if (!request || typeof request !== "object") {
    return undefined;
  }

  const headers = request.headers;

  if (!headers || typeof headers !== "object") {
    return undefined;
  }

  const target = name.toLowerCase();

  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }

  return undefined;
}

/**
 * =============================================================================
 * 9. BEARER TOKEN EXTRACTION
 * =============================================================================
 */

export function extractBearerToken(
  request,
  {
    headerName = DEFAULTS.authorizationHeader,
    maxLength = DEFAULTS.maxTokenLength,
  } = {},
) {
  const header = getHeader(request, headerName);

  if (header === undefined || header === null) {
    return null;
  }

  if (typeof header !== "string") {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CREDENTIALS,
      },
    );
  }

  const match = /^Bearer\s+([^\s]+)$/i.exec(header.trim());

  if (!match) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CREDENTIALS,
      },
    );
  }

  const token = match[1];

  if (
    token.length === 0 ||
    token.length > maxLength
  ) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CREDENTIALS,
      },
    );
  }

  return token;
}

/**
 * =============================================================================
 * 10. TOKEN CLAIM VALIDATION
 * =============================================================================
 *
 * Cryptographic verification must happen before these checks.
 *
 * verifyAccessToken must reject invalid signatures, unsupported algorithms,
 * malformed tokens, and invalid cryptographic key configurations.
 *
 * =============================================================================
 */

export function validateTokenClaims(
  claims,
  {
    issuer,
    audience,
    clockToleranceSeconds = DEFAULTS.clockToleranceSeconds,
    now = Math.floor(Date.now() / 1000),
  } = {},
) {
  if (!isPlainObject(claims)) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CLAIMS,
      },
    );
  }

  const subject = claims.sub;

  if (
    !isNonEmptyString(subject) ||
    subject.length > DEFAULTS.maxSubjectLength
  ) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CLAIMS,
      },
    );
  }

  if (
    !Number.isSafeInteger(claims.exp) ||
    claims.exp <= 0
  ) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CLAIMS,
      },
    );
  }

  if (
    now - clockToleranceSeconds >= claims.exp
  ) {
    throw new AuthenticationError(
      "Authentication credentials have expired.",
      {
        code: ERROR_CODES.EXPIRED_CREDENTIALS,
      },
    );
  }

  if (claims.nbf !== undefined) {
    if (
      !Number.isSafeInteger(claims.nbf) ||
      claims.nbf <= 0 ||
      now + clockToleranceSeconds < claims.nbf
    ) {
      throw new AuthenticationError(
        "Invalid authentication credentials.",
        {
          code: ERROR_CODES.INVALID_CLAIMS,
        },
      );
    }
  }

  if (
    issuer !== undefined &&
    claims.iss !== issuer
  ) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CLAIMS,
      },
    );
  }

  if (audience !== undefined) {
    const tokenAudiences = Array.isArray(claims.aud)
      ? claims.aud
      : [claims.aud];

    if (!tokenAudiences.includes(audience)) {
      throw new AuthenticationError(
        "Invalid authentication credentials.",
        {
          code: ERROR_CODES.INVALID_CLAIMS,
        },
      );
    }
  }

  return Object.freeze({
    subject,
    issuer: claims.iss ?? null,
    audience: claims.aud ?? null,
    expiresAt: claims.exp,
    issuedAt: Number.isSafeInteger(claims.iat)
      ? claims.iat
      : null,
    tokenId: isNonEmptyString(claims.jti)
      ? claims.jti
      : null,
  });
}

/**
 * =============================================================================
 * 11. PRINCIPAL NORMALIZATION
 * =============================================================================
 *
 * The principal loader must resolve the subject against trusted application
 * data. Token-provided role claims must not be the sole authorization source.
 *
 * =============================================================================
 */

export function normalizePrincipal(principal) {
  if (!isPlainObject(principal)) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CREDENTIALS,
      },
    );
  }

  const id = normalizeString(
    principal.id ?? principal.userId,
  );

  if (
    !id ||
    id.length > DEFAULTS.maxSubjectLength
  ) {
    throw new AuthenticationError(
      "Invalid authentication credentials.",
      {
        code: ERROR_CODES.INVALID_CREDENTIALS,
      },
    );
  }

  if (
    principal.active === false ||
    principal.isActive === false ||
    principal.disabled === true ||
    principal.isDisabled === true
  ) {
    throw new AuthenticationError(
      "This account is not available.",
      {
        code: ERROR_CODES.INACTIVE_ACCOUNT,
      },
    );
  }

  const roles = normalizeStringArray(
    principal.roles ??
    (principal.role ? [principal.role] : []),
  );

  const permissions = normalizeStringArray(
    principal.permissions,
  );

  if (!roles.every(isValidRole)) {
    throw new AuthConfigurationError(
      "The principal contains an invalid role configuration.",
    );
  }

  if (!permissions.every(isValidPermission)) {
    throw new AuthConfigurationError(
      "The principal contains an invalid permission configuration.",
    );
  }

  return Object.freeze({
    id,
    email: isNonEmptyString(principal.email)
      ? principal.email.trim().toLowerCase()
      : null,

    name: isNonEmptyString(principal.name)
      ? principal.name.trim()
      : null,

    roles: Object.freeze(roles),
    permissions: Object.freeze(permissions),

    status: principal.status ?? null,

    tenantId: isNonEmptyString(principal.tenantId)
      ? principal.tenantId
      : null,

    metadata: Object.freeze({}),
  });
}

/**
 * =============================================================================
 * 12. RESPONSE HELPERS
 * =============================================================================
 */

function sendJson(response, statusCode, payload) {
  if (!response || typeof response !== "object") {
    throw new TypeError("A valid response object is required.");
  }

  if (typeof response.status === "function") {
    const result = response.status(statusCode);

    if (result && typeof result.json === "function") {
      return result.json(payload);
    }

    if (typeof response.json === "function") {
      return response.json(payload);
    }
  }

  if (typeof response.writeHead === "function") {
    response.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    return response.end(JSON.stringify(payload));
  }

  throw new TypeError(
    "Unsupported response interface.",
  );
}

function sendAuthenticationError(response, error) {
  const statusCode =
    error.statusCode === HTTP_STATUS.INTERNAL_SERVER_ERROR
      ? HTTP_STATUS.INTERNAL_SERVER_ERROR
      : error.statusCode ?? HTTP_STATUS.UNAUTHORIZED;

  const message =
    error.expose === true
      ? error.message
      : "An authentication error occurred.";

  return sendJson(response, statusCode, {
    success: false,
    error: {
      code: error.expose === true
        ? error.code
        : ERROR_CODES.INTERNAL_ERROR,
      message,
    },
  });
}

function sendAuthorizationError(response, error) {
  return sendJson(
    response,
    HTTP_STATUS.FORBIDDEN,
    {
      success: false,
      error: {
        code: ERROR_CODES.FORBIDDEN,
        message: error.message,
      },
    },
  );
}

/**
 * =============================================================================
 * 13. AUTHENTICATION ENGINE
 * =============================================================================
 *
 * Usage:
 *
 * const auth = createAuth({
 *   verifyAccessToken,
 *   loadPrincipal,
 *   issuer: process.env.AUTH_ISSUER,
 *   audience: process.env.AUTH_AUDIENCE
 * });
 *
 * =============================================================================
 */

export function createAuth({
  verifyAccessToken,
  loadPrincipal,

  issuer,
  audience,

  clockToleranceSeconds =
    DEFAULTS.clockToleranceSeconds,

  headerName =
    DEFAULTS.authorizationHeader,

  maxTokenLength =
    DEFAULTS.maxTokenLength,

  onAuthenticationFailure,
} = {}) {
  if (typeof verifyAccessToken !== "function") {
    throw new AuthConfigurationError(
      "A trusted verifyAccessToken function is required.",
    );
  }

  if (typeof loadPrincipal !== "function") {
    throw new AuthConfigurationError(
      "A trusted loadPrincipal function is required.",
    );
  }

  if (
    !Number.isInteger(clockToleranceSeconds) ||
    clockToleranceSeconds < 0 ||
    clockToleranceSeconds > 60
  ) {
    throw new AuthConfigurationError(
      "Invalid authentication clock tolerance.",
    );
  }

  if (
    !Number.isInteger(maxTokenLength) ||
    maxTokenLength < 1 ||
    maxTokenLength > DEFAULTS.maxTokenLength
  ) {
    throw new AuthConfigurationError(
      "Invalid maximum token length.",
    );
  }

  if (
    onAuthenticationFailure !== undefined &&
    typeof onAuthenticationFailure !== "function"
  ) {
    throw new AuthConfigurationError(
      "onAuthenticationFailure must be a function.",
    );
  }

  /**
   * Resolve and validate a request's authentication context.
   */

  async function resolveAuthentication(request) {
    const token = extractBearerToken(request, {
      headerName,
      maxLength: maxTokenLength,
    });

    if (!token) {
      throw new AuthenticationError(
        "Authentication is required.",
        {
          code: ERROR_CODES.MISSING_CREDENTIALS,
        },
      );
    }

    let claims;

    try {
      /**
       * The supplied verifier must perform actual cryptographic verification.
       *
       * Expected contract:
       *
       * verifyAccessToken(token) -> Promise<verifiedClaims>
       *
       * It must validate the signature and reject unsupported algorithms.
       */

      claims = await verifyAccessToken(token);
    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw error;
      }

      logger.warn("Access-token verification failed.", {
        reason: "TOKEN_VERIFICATION_FAILED",
      });

      throw new AuthenticationError(
        "Invalid authentication credentials.",
        {
          code: ERROR_CODES.INVALID_CREDENTIALS,
        },
      );
    }

    const validatedClaims = validateTokenClaims(
      claims,
      {
        issuer,
        audience,
        clockToleranceSeconds,
      },
    );

    let principal;

    try {
      principal = await loadPrincipal({
        subject: validatedClaims.subject,
        claims,
      });
    } catch (error) {
      logger.error("Principal resolution failed.", {
        reason: "PRINCIPAL_RESOLUTION_FAILED",
      });

      throw new AuthenticationError(
        "Unable to authenticate this account.",
        {
          code: ERROR_CODES.INVALID_CREDENTIALS,
        },
      );
    }

    if (!principal) {
      throw new AuthenticationError(
        "Invalid authentication credentials.",
        {
          code: ERROR_CODES.INVALID_CREDENTIALS,
        },
      );
    }

    const normalizedPrincipal =
      normalizePrincipal(principal);

    if (
      normalizedPrincipal.id !== validatedClaims.subject
    ) {
      logger.warn("Authentication subject mismatch.", {
        reason: "SUBJECT_MISMATCH",
      });

      throw new AuthenticationError(
        "Invalid authentication credentials.",
        {
          code: ERROR_CODES.INVALID_CREDENTIALS,
        },
      );
    }

    return Object.freeze({
      principal: normalizedPrincipal,

      claims: validatedClaims,

      authenticatedAt: new Date().toISOString(),

      authenticationType: "bearer",
    });
  }

  /**
   * Required authentication middleware.
   *
   * Supports both:
   *   - Express-compatible async middleware.
   *   - Serverless handlers through the returned context.
   */

  async function authenticate(request, response, next) {
    try {
      const context = await resolveAuthentication(request);

      request.auth = context;
      request.user = context.principal;

      if (typeof next === "function") {
        return next();
      }

      return context;
    } catch (error) {
      if (typeof onAuthenticationFailure === "function") {
        try {
          await onAuthenticationFailure({
            error,
            request,
          });
        } catch {
          logger.error(
            "Authentication failure callback failed.",
          );
        }
      }

      if (response) {
        return sendAuthenticationError(response, error);
      }

      throw error;
    }
  }

  /**
   * Optional authentication.
   *
   * Requests without a bearer token continue as anonymous.
   * Invalid tokens are still rejected rather than silently ignored.
   */

  async function optionalAuthenticate(
    request,
    response,
    next,
  ) {
    const token = extractBearerToken(request, {
      headerName,
      maxLength: maxTokenLength,
    });

    if (!token) {
      request.auth = null;
      request.user = null;

      if (typeof next === "function") {
        return next();
      }

      return null;
    }

    return authenticate(request, response, next);
  }

  return Object.freeze({
    authenticate,
    optionalAuthenticate,
    resolveAuthentication,
  });
}

/**
 * =============================================================================
 * 14. ROLE-BASED ACCESS CONTROL
 * =============================================================================
 *
 * Access is granted when the authenticated principal has at least one
 * explicitly permitted role.
 *
 * =============================================================================
 */

export function requireRole(
  allowedRoles,
  {
    mode = "any",
  } = {},
) {
  const roles = normalizeStringArray(
    Array.isArray(allowedRoles)
      ? allowedRoles
      : [allowedRoles],
  );

  if (
    roles.length === 0 ||
    !roles.every(isValidRole)
  ) {
    throw new AuthConfigurationError(
      "requireRole needs one or more valid roles.",
    );
  }

  if (!["any", "all"].includes(mode)) {
    throw new AuthConfigurationError(
      "Role authorization mode must be any or all.",
    );
  }

  return function authorizeRole(
    request,
    response,
    next,
  ) {
    try {
      const principal = request?.auth?.principal;

      if (!principal) {
        throw new AuthenticationError(
          "Authentication is required.",
          {
            code: ERROR_CODES.MISSING_CREDENTIALS,
          },
        );
      }

      const principalRoles = new Set(
        principal.roles ?? [],
      );

      const authorized = mode === "all"
        ? roles.every((role) => principalRoles.has(role))
        : roles.some((role) => principalRoles.has(role));

      if (!authorized) {
        throw new AuthorizationError();
      }

      if (typeof next === "function") {
        return next();
      }

      return true;
    } catch (error) {
      if (response) {
        if (error instanceof AuthenticationError) {
          return sendAuthenticationError(response, error);
        }

        return sendAuthorizationError(
          response,
          error instanceof AuthorizationError
            ? error
            : new AuthorizationError(),
        );
      }

      throw error;
    }
  };
}

/**
 * =============================================================================
 * 15. PERMISSION-BASED ACCESS CONTROL
 * =============================================================================
 *
 * Permissions should use explicit application-level identifiers.
 *
 * Examples:
 *
 * application:read
 * application:create
 * application:update
 * application:delete
 * payment:verify
 * document:download
 * admin:users:manage
 *
 * =============================================================================
 */

export function requirePermission(
  requiredPermissions,
  {
    mode = "all",
  } = {},
) {
  const permissions = normalizeStringArray(
    Array.isArray(requiredPermissions)
      ? requiredPermissions
      : [requiredPermissions],
  );

  if (
    permissions.length === 0 ||
    !permissions.every(isValidPermission)
  ) {
    throw new AuthConfigurationError(
      "requirePermission needs valid permissions.",
    );
  }

  if (!["any", "all"].includes(mode)) {
    throw new AuthConfigurationError(
      "Permission mode must be any or all.",
    );
  }

  return function authorizePermission(
    request,
    response,
    next,
  ) {
    try {
      const principal = request?.auth?.principal;

      if (!principal) {
        throw new AuthenticationError(
          "Authentication is required.",
          {
            code: ERROR_CODES.MISSING_CREDENTIALS,
          },
        );
      }

      const grantedPermissions = new Set(
        principal.permissions ?? [],
      );

      const authorized = mode === "all"
        ? permissions.every(
          (permission) => grantedPermissions.has(permission),
        )
        : permissions.some(
          (permission) => grantedPermissions.has(permission),
        );

      if (!authorized) {
        throw new AuthorizationError();
      }

      if (typeof next === "function") {
        return next();
      }

      return true;
    } catch (error) {
      if (response) {
        if (error instanceof AuthenticationError) {
          return sendAuthenticationError(response, error);
        }

        return sendAuthorizationError(
          response,
          error instanceof AuthorizationError
            ? error
            : new AuthorizationError(),
        );
      }

      throw error;
    }
  };
}

/**
 * =============================================================================
 * 16. RESOURCE OWNERSHIP ENFORCEMENT
 * =============================================================================
 *
 * Use this helper for applicant records, uploaded documents, payments,
 * applications, and other user-owned resources.
 *
 * Resource ownership must be determined from trusted server-side data.
 *
 * =============================================================================
 */

export function requireOwnership({
  getResourceOwnerId,
  getPrincipalId = (principal) => principal.id,
  allowRoles = [],
} = {}) {
  if (typeof getResourceOwnerId !== "function") {
    throw new AuthConfigurationError(
      "getResourceOwnerId must be a function.",
    );
  }

  if (typeof getPrincipalId !== "function") {
    throw new AuthConfigurationError(
      "getPrincipalId must be a function.",
    );
  }

  const privilegedRoles = normalizeStringArray(allowRoles);

  if (!privilegedRoles.every(isValidRole)) {
    throw new AuthConfigurationError(
      "Invalid privileged ownership roles.",
    );
  }

  return async function authorizeOwnership(
    request,
    response,
    next,
  ) {
    try {
      const principal = request?.auth?.principal;

      if (!principal) {
        throw new AuthenticationError(
          "Authentication is required.",
          {
            code: ERROR_CODES.MISSING_CREDENTIALS,
          },
        );
      }

      const principalId = getPrincipalId(principal);

      if (!isNonEmptyString(principalId)) {
        throw new AuthorizationError();
      }

      const hasPrivilegedRole = privilegedRoles.some(
        (role) => principal.roles.includes(role),
      );

      if (hasPrivilegedRole) {
        if (typeof next === "function") {
          return next();
        }

        return true;
      }

      const resourceOwnerId = await getResourceOwnerId(
        request,
        principal,
      );

      if (
        !isNonEmptyString(resourceOwnerId) ||
        resourceOwnerId !== principalId
      ) {
        throw new AuthorizationError();
      }

      if (typeof next === "function") {
        return next();
      }

      return true;
    } catch (error) {
      if (response) {
        if (error instanceof AuthenticationError) {
          return sendAuthenticationError(response, error);
        }

        return sendAuthorizationError(
          response,
          error instanceof AuthorizationError
            ? error
            : new AuthorizationError(),
        );
      }

      throw error;
    }
  };
}

/**
 * =============================================================================
 * 17. TENANT ISOLATION
 * =============================================================================
 *
 * Multi-tenant operations must validate tenant identity independently
 * from user authentication.
 *
 * Never trust a tenant identifier supplied by the browser without
 * checking the authenticated principal's membership.
 *
 * =============================================================================
 */

export function requireTenant({
  getRequestedTenantId = (request) =>
    request?.params?.tenantId ??
    request?.body?.tenantId ??
    request?.query?.tenantId,

  allowRoles = [],
} = {}) {
  if (typeof getRequestedTenantId !== "function") {
    throw new AuthConfigurationError(
      "getRequestedTenantId must be a function.",
    );
  }

  const privilegedRoles = normalizeStringArray(allowRoles);

  if (!privilegedRoles.every(isValidRole)) {
    throw new AuthConfigurationError(
      "Invalid tenant authorization roles.",
    );
  }

  return function authorizeTenant(
    request,
    response,
    next,
  ) {
    try {
      const principal = request?.auth?.principal;

      if (!principal) {
        throw new AuthenticationError(
          "Authentication is required.",
          {
            code: ERROR_CODES.MISSING_CREDENTIALS,
          },
        );
      }

      const requestedTenantId = getRequestedTenantId(request);

      if (!isNonEmptyString(requestedTenantId)) {
        throw new AuthorizationError();
      }

      const hasPrivilegedRole = privilegedRoles.some(
        (role) => principal.roles.includes(role),
      );

      if (
        !hasPrivilegedRole &&
        principal.tenantId !== requestedTenantId
      ) {
        throw new AuthorizationError();
      }

      request.auth.tenantId = requestedTenantId;

      if (typeof next === "function") {
        return next();
      }

      return true;
    } catch (error) {
      if (response) {
        if (error instanceof AuthenticationError) {
          return sendAuthenticationError(response, error);
        }

        return sendAuthorizationError(
          response,
          error instanceof AuthorizationError
            ? error
            : new AuthorizationError(),
        );
      }

      throw error;
    }
  };
}

/**
 * =============================================================================
 * 18. AUTHENTICATION CONTEXT ACCESSOR
 * =============================================================================
 */

export function getAuthenticatedPrincipal(request) {
  const principal = request?.auth?.principal;

  if (!principal) {
    throw new AuthenticationError(
      "Authentication is required.",
      {
        code: ERROR_CODES.MISSING_CREDENTIALS,
      },
    );
  }

  return principal;
}

/**
 * =============================================================================
 * 19. SAFE IDENTITY SNAPSHOT
 * =============================================================================
 *
 * Returns only non-secret identity information.
 *
 * Never include access tokens, refresh tokens, passwords, or raw claims.
 *
 * =============================================================================
 */

export function getIdentitySnapshot(request) {
  const principal = getAuthenticatedPrincipal(request);

  return Object.freeze({
    id: principal.id,
    email: principal.email,
    name: principal.name,
    roles: [...principal.roles],
    permissions: [...principal.permissions],
    tenantId: principal.tenantId,
  });
}

/**
 * =============================================================================
 * 20. AUTHORIZATION ASSERTIONS
 * =============================================================================
 */

export function assertAuthenticated(request) {
  const principal = request?.auth?.principal;

  if (!principal) {
    throw new AuthenticationError(
      "Authentication is required.",
      {
        code: ERROR_CODES.MISSING_CREDENTIALS,
      },
    );
  }

  return principal;
}

export function assertRoles(
  request,
  allowedRoles,
  {
    mode = "any",
  } = {},
) {
  const principal = assertAuthenticated(request);

  const roles = normalizeStringArray(
    Array.isArray(allowedRoles)
      ? allowedRoles
      : [allowedRoles],
  );

  if (
    roles.length === 0 ||
    !roles.every(isValidRole)
  ) {
    throw new AuthConfigurationError(
      "Invalid role assertion configuration.",
    );
  }

  const currentRoles = new Set(principal.roles);

  const authorized = mode === "all"
    ? roles.every((role) => currentRoles.has(role))
    : roles.some((role) => currentRoles.has(role));

  if (!authorized) {
    throw new AuthorizationError();
  }

  return principal;
}

export function assertPermissions(
  request,
  requiredPermissions,
  {
    mode = "all",
  } = {},
) {
  const principal = assertAuthenticated(request);

  const permissions = normalizeStringArray(
    Array.isArray(requiredPermissions)
      ? requiredPermissions
      : [requiredPermissions],
  );

  if (
    permissions.length === 0 ||
    !permissions.every(isValidPermission)
  ) {
    throw new AuthConfigurationError(
      "Invalid permission assertion configuration.",
    );
  }

  const currentPermissions = new Set(
    principal.permissions,
  );

  const authorized = mode === "any"
    ? permissions.some(
      (permission) => currentPermissions.has(permission),
    )
    : permissions.every(
      (permission) => currentPermissions.has(permission),
    );

  if (!authorized) {
    throw new AuthorizationError();
  }

  return principal;
}

/**
 * =============================================================================
 * 21. EXPORTS
 * =============================================================================
 */

export const AUTH_POLICY = Object.freeze({
  id: POLICY,
  version: "3.0.0",
  authentication: "bearer",
  authorization: [
    "role-based",
    "permission-based",
    "resource-ownership",
    "tenant-isolation",
  ],
});

export default createAuth;

/**
 * =============================================================================
 * END OF FILE
 * =============================================================================
 */
