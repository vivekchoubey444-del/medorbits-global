/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File          : /openai/clients/middleware/error-normalizer.js
 * Version       : 8.0.0
 * Project       : MedOrbits Global
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Module        : ECMAScript Module
 * Framework     : Express-compatible middleware
 * Policy        : MO-OPENAI-CLIENTS-001
 * Classification: Internal Engineering Middleware
 * Status        : Production Candidate
 *
 * ============================================================================
 * 1. PURPOSE
 * ============================================================================
 *
 * Provides centralized error normalization and HTTP error responses
 * for MedOrbits OpenAI client integrations.
 *
 * Responsibilities:
 *
 * - Normalize OpenAI SDK and application errors.
 * - Convert errors into predictable HTTP responses.
 * - Prevent credential and internal-detail disclosure.
 * - Generate and propagate request correlation identifiers.
 * - Preserve HTTP headers when possible.
 * - Handle already-sent responses safely.
 * - Produce structured, sanitized operational logs.
 * - Support dependency-injected logging.
 * - Support production and development response policies.
 * - Avoid coupling to Express as a runtime dependency.
 *
 * ============================================================================
 * 2. SECURITY POLICY
 * ============================================================================
 *
 * - Never return raw provider error messages.
 * - Never return API credentials or authorization headers.
 * - Never return request or response bodies.
 * - Never return raw stack traces in production.
 * - Never serialize arbitrary error objects into HTTP responses.
 * - Never log request or response bodies.
 * - Never trust arbitrary HTTP status values without validation.
 * - Never expose internal exception causes.
 * - Never treat model-generated content as authorization.
 *
 * ============================================================================
 * 3. ARCHITECTURE
 * ============================================================================
 *
 * Express Error Handler
 *         |
 *         v
 * error-normalizer.js
 *         |
 *         +-----------------------------+
 *         |                             |
 *         v                             v
 * client.errors.js              Request Context
 *         |                             |
 *         v                             v
 * Canonical Error                Correlation ID
 * Normalization                        |
 *         |                             |
 *         +--------------+--------------+
 *                        |
 *                        v
 *                Safe HTTP Response
 *
 * ============================================================================
 * 4. ERROR RESPONSE CONTRACT
 * ============================================================================
 *
 * {
 *   "success": false,
 *   "error": {
 *     "code": "OPENAI_API_ERROR",
 *     "message": "The OpenAI request could not be completed."
 *   },
 *   "requestId": "correlation-id"
 * }
 *
 * Additional diagnostic fields are development-only and explicitly
 * controlled by middleware configuration.
 *
 * ============================================================================
 */

import { randomUUID } from 'node:crypto';

import {
    normalizeOpenAIError as normalizeCanonicalError,
} from '../client.errors.js';

/* ============================================================================
 * 5. VERSION AND DEFAULT POLICY
 * ============================================================================
 */

export const ERROR_NORMALIZER_VERSION = '8.0.0';

export const ERROR_NORMALIZER_DEFAULTS = Object.freeze({
    environment: process.env.NODE_ENV ?? 'production',

    includeStack: false,

    includeDetails: false,

    includeRequestId: true,

    exposeProviderMessages: false,

    logClientErrors: false,

    logServerErrors: true,

    trustIncomingRequestId: false,

    requestIdHeader: 'X-Request-ID',

    responseSuccessField: 'success',

    responseErrorField: 'error',

    defaultMessage: 'The request could not be completed.',

    internalMessage: 'An internal server error occurred.',

    providerMessage: 'The OpenAI request could not be completed.',

    validationMessage: 'The request contains invalid data.',
});

/**
 * HTTP status codes used by the middleware.
 */
export const ERROR_HTTP_STATUS = Object.freeze({
    BAD_REQUEST: 400,

    UNAUTHORIZED: 401,

    FORBIDDEN: 403,

    NOT_FOUND: 404,

    METHOD_NOT_ALLOWED: 405,

    CONFLICT: 409,

    PAYLOAD_TOO_LARGE: 413,

    UNPROCESSABLE_ENTITY: 422,

    TOO_EARLY: 425,

    TOO_MANY_REQUESTS: 429,

    INTERNAL_SERVER_ERROR: 500,

    BAD_GATEWAY: 502,

    SERVICE_UNAVAILABLE: 503,

    GATEWAY_TIMEOUT: 504,
});

/**
 * Known application error codes.
 *
 * Unknown error codes are treated as internal errors unless their
 * HTTP status and classification can be safely established.
 */
export const ERROR_CODES = Object.freeze({
    CONFIGURATION: 'OPENAI_CONFIGURATION_ERROR',

    VALIDATION: 'OPENAI_VALIDATION_ERROR',

    INVALID_REQUEST: 'OPENAI_INVALID_REQUEST',

    AUTHENTICATION: 'OPENAI_AUTHENTICATION_ERROR',

    AUTHORIZATION: 'OPENAI_AUTHORIZATION_ERROR',

    PERMISSION: 'OPENAI_PERMISSION_ERROR',

    NOT_FOUND: 'OPENAI_NOT_FOUND_ERROR',

    RATE_LIMIT: 'OPENAI_RATE_LIMIT_ERROR',

    TIMEOUT: 'OPENAI_TIMEOUT_ERROR',

    NETWORK: 'OPENAI_NETWORK_ERROR',

    ABORTED: 'OPENAI_ABORTED_ERROR',

    API: 'OPENAI_API_ERROR',

    RESPONSE: 'OPENAI_RESPONSE_ERROR',

    RESOURCE_LIMIT: 'OPENAI_RESOURCE_LIMIT_ERROR',

    LIFECYCLE: 'OPENAI_LIFECYCLE_ERROR',

    SHUTDOWN: 'OPENAI_SHUTDOWN_ERROR',

    INTERNAL: 'OPENAI_INTERNAL_ERROR',

    UNKNOWN: 'OPENAI_UNKNOWN_ERROR',
});

/* ============================================================================
 * 6. SAFE PUBLIC ERROR MESSAGES
 * ============================================================================
 */

const PUBLIC_ERROR_MESSAGES = Object.freeze({
    [ERROR_CODES.VALIDATION]:
        'The request contains invalid data.',

    [ERROR_CODES.INVALID_REQUEST]:
        'The request is invalid.',

    [ERROR_CODES.AUTHENTICATION]:
        'Authentication failed.',

    [ERROR_CODES.AUTHORIZATION]:
        'Access to this resource is denied.',

    [ERROR_CODES.PERMISSION]:
        'You do not have permission to perform this operation.',

    [ERROR_CODES.NOT_FOUND]:
        'The requested resource was not found.',

    [ERROR_CODES.RATE_LIMIT]:
        'The request limit has been reached. Please try again later.',

    [ERROR_CODES.TIMEOUT]:
        'The request timed out.',

    [ERROR_CODES.NETWORK]:
        'The upstream service could not be reached.',

    [ERROR_CODES.ABORTED]:
        'The request was cancelled.',

    [ERROR_CODES.API]:
        'The OpenAI request could not be completed.',

    [ERROR_CODES.RESPONSE]:
        'The upstream service returned an invalid response.',

    [ERROR_CODES.RESOURCE_LIMIT]:
        'The requested operation exceeds an allowed resource limit.',

    [ERROR_CODES.LIFECYCLE]:
        'The service is temporarily unavailable.',

    [ERROR_CODES.SHUTDOWN]:
        'The service is shutting down.',

    [ERROR_CODES.CONFIGURATION]:
        'The service is not correctly configured.',

    [ERROR_CODES.INTERNAL]:
        'An internal server error occurred.',

    [ERROR_CODES.UNKNOWN]:
        'An unexpected error occurred.',
});

/* ============================================================================
 * 7. INTERNAL VALIDATION HELPERS
 * ============================================================================
 */

function isPlainObject(value) {
    if (
        value === null ||
        typeof value !== 'object' ||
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

function assertOptions(options) {
    if (!isPlainObject(options)) {
        throw new TypeError(
            'Error normalizer options must be a plain object.'
        );
    }
}

function assertFunction(value, name) {
    if (typeof value !== 'function') {
        throw new TypeError(`${name} must be a function.`);
    }
}

function readBoolean(value, fallback, name) {
    if (value === undefined) {
        return fallback;
    }

    if (typeof value !== 'boolean') {
        throw new TypeError(`${name} must be a boolean.`);
    }

    return value;
}

function readEnvironment(value) {
    if (
        typeof value !== 'string' ||
        value.trim().length === 0
    ) {
        return ERROR_NORMALIZER_DEFAULTS.environment;
    }

    return value.trim().toLowerCase();
}

function normalizeHeaderName(value) {
    if (
        typeof value !== 'string' ||
        !/^[A-Za-z0-9-]{1,64}$/.test(value)
    ) {
        throw new TypeError(
            'requestIdHeader must be a valid HTTP header name.'
        );
    }

    return value;
}

/* ============================================================================
 * 8. REQUEST IDENTIFIER MANAGEMENT
 * ============================================================================
 */

/**
 * Validates a request identifier.
 *
 * Only conservative, non-sensitive identifier characters are accepted.
 */
export function validateRequestId(value) {
    if (
        typeof value !== 'string' ||
        value.length < 8 ||
        value.length > 128
    ) {
        return false;
    }

    return /^[A-Za-z0-9._:-]+$/.test(value);
}

/**
 * Extracts a request identifier from trusted request context.
 *
 * Incoming client-supplied identifiers are not trusted by default.
 */
export function getRequestId(req, options = {}) {
    const trustIncoming = options.trustIncomingRequestId === true;

    const candidates = [
        req?.id,
        req?.requestId,
        req?.context?.requestId,
    ];

    if (trustIncoming) {
        candidates.push(
            req?.headers?.['x-request-id']
        );
    }

    for (const candidate of candidates) {
        if (validateRequestId(candidate)) {
            return candidate;
        }
    }

    return randomUUID();
}

/**
 * Assigns the correlation identifier to the request context.
 *
 * Does not overwrite a valid existing request identifier.
 */
export function attachRequestId(req, options = {}) {
    if (!req || typeof req !== 'object') {
        throw new TypeError('A valid request object is required.');
    }

    const existing =
        req.id ??
        req.requestId ??
        req.context?.requestId;

    const requestId = validateRequestId(existing)
        ? existing
        : getRequestId(req, options);

    req.requestId = requestId;

    if (!req.id) {
        req.id = requestId;
    }

    return requestId;
}

/* ============================================================================
 * 9. ERROR CLASSIFICATION
 * ============================================================================
 */

function getSafeStatus(error) {
    const status = error?.status ?? error?.statusCode;

    if (
        !Number.isInteger(status) ||
        status < 400 ||
        status > 599
    ) {
        return ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR;
    }

    return status;
}

function getSafeErrorCode(error) {
    const code = error?.code;

    if (
        typeof code !== 'string' ||
        !/^[A-Z0-9_]{1,100}$/.test(code)
    ) {
        return ERROR_CODES.INTERNAL;
    }

    if (
        Object.values(ERROR_CODES).includes(code)
    ) {
        return code;
    }

    /*
     * Unknown codes are not reflected to the client.
     */
    return ERROR_CODES.INTERNAL;
}

function getStatusFromCode(code) {
    const mappings = {
        [ERROR_CODES.VALIDATION]:
            ERROR_HTTP_STATUS.BAD_REQUEST,

        [ERROR_CODES.INVALID_REQUEST]:
            ERROR_HTTP_STATUS.BAD_REQUEST,

        [ERROR_CODES.AUTHENTICATION]:
            ERROR_HTTP_STATUS.UNAUTHORIZED,

        [ERROR_CODES.AUTHORIZATION]:
            ERROR_HTTP_STATUS.FORBIDDEN,

        [ERROR_CODES.PERMISSION]:
            ERROR_HTTP_STATUS.FORBIDDEN,

        [ERROR_CODES.NOT_FOUND]:
            ERROR_HTTP_STATUS.NOT_FOUND,

        [ERROR_CODES.RATE_LIMIT]:
            ERROR_HTTP_STATUS.TOO_MANY_REQUESTS,

        [ERROR_CODES.TIMEOUT]:
            ERROR_HTTP_STATUS.GATEWAY_TIMEOUT,

        [ERROR_CODES.NETWORK]:
            ERROR_HTTP_STATUS.BAD_GATEWAY,

        [ERROR_CODES.ABORTED]:
            499,

        [ERROR_CODES.API]:
            ERROR_HTTP_STATUS.BAD_GATEWAY,

        [ERROR_CODES.RESPONSE]:
            ERROR_HTTP_STATUS.BAD_GATEWAY,

        [ERROR_CODES.RESOURCE_LIMIT]:
            ERROR_HTTP_STATUS.PAYLOAD_TOO_LARGE,

        [ERROR_CODES.LIFECYCLE]:
            ERROR_HTTP_STATUS.SERVICE_UNAVAILABLE,

        [ERROR_CODES.SHUTDOWN]:
            ERROR_HTTP_STATUS.SERVICE_UNAVAILABLE,

        [ERROR_CODES.CONFIGURATION]:
            ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR,

        [ERROR_CODES.INTERNAL]:
            ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR,

        [ERROR_CODES.UNKNOWN]:
            ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR,
    };

    return mappings[code] ??
        ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR;
}

/**
 * Converts an arbitrary error into a canonical error representation.
 *
 * If the shared normalizer fails, a safe internal fallback is used.
 */
export function normalizeError(error) {
    try {
        const normalized = normalizeCanonicalError(error);

        if (
            normalized &&
            typeof normalized === 'object'
        ) {
            return normalized;
        }
    } catch {
        // Fail closed: never allow a normalization failure to expose
        // the original error.
    }

    return Object.freeze({
        name: 'OpenAIClientError',
        code: ERROR_CODES.INTERNAL,
        message: 'An internal server error occurred.',
        status: ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR,
        retryable: false,
        isOperational: false,
        requestId: null,
    });
}

/* ============================================================================
 * 10. PUBLIC RESPONSE GENERATION
 * ============================================================================
 */

/**
 * Produces a response-safe error object.
 *
 * Does not return:
 * - Stack traces.
 * - Cause chains.
 * - Raw provider messages.
 * - Request bodies.
 * - Response bodies.
 * - Credentials.
 * - Arbitrary error metadata.
 */
export function normalizeErrorForResponse(
    error,
    options = {}
) {
    assertOptions(options);

    const normalized = normalizeError(error);

    const code = getSafeErrorCode(normalized);

    const status =
        Number.isInteger(normalized.status) &&
        normalized.status >= 400 &&
        normalized.status <= 599
            ? normalized.status
            : getStatusFromCode(code);

    const environment = readEnvironment(
        options.environment
    );

    const isProduction = environment === 'production';

    const includeDetails = readBoolean(
        options.includeDetails,
        false,
        'includeDetails'
    );

    const includeStack = readBoolean(
        options.includeStack,
        false,
        'includeStack'
    );

    const message = PUBLIC_ERROR_MESSAGES[code] ??
        (
            status >= 500
                ? ERROR_NORMALIZER_DEFAULTS.internalMessage
                : ERROR_NORMALIZER_DEFAULTS.defaultMessage
        );

    const result = {
        success: false,

        error: {
            code,
            message,
        },
    };

    if (!isProduction && includeDetails) {
        result.error.details = {
            status,
            type: safeDiagnosticString(normalized.type),
        };
    }

    if (
        !isProduction &&
        includeStack &&
        typeof normalized.stack === 'string'
    ) {
        result.error.stack = normalized.stack.slice(0, 12_000);
    }

    return {
        status,
        body: result,
    };
}

/* ============================================================================
 * 11. SAFE DIAGNOSTIC HELPERS
 * ============================================================================
 */

function safeDiagnosticString(value, maximumLength = 128) {
    if (
        typeof value !== 'string' ||
        value.length === 0
    ) {
        return null;
    }

    if (/[\u0000-\u001F\u007F]/.test(value)) {
        return null;
    }

    return value.slice(0, maximumLength);
}

function safeRequestMethod(value) {
    if (
        typeof value !== 'string' ||
        !/^[A-Z]{1,16}$/.test(value)
    ) {
        return null;
    }

    return value;
}

function safeRouteName(req) {
    const routePath = req?.route?.path;

    if (typeof routePath === 'string') {
        return routePath.slice(0, 256);
    }

    if (
        typeof req?.baseUrl === 'string' &&
        req.baseUrl.length > 0
    ) {
        return req.baseUrl.slice(0, 256);
    }

    return null;
}

function createLogRecord(error, req, requestId, status) {
    const normalized = normalizeError(error);

    return Object.freeze({
        timestamp: new Date().toISOString(),

        level: status >= 500 ? 'error' : 'warn',

        service: 'medorbits-openai',

        component: 'error-normalizer',

        requestId,

        method: safeRequestMethod(req?.method),

        route: safeRouteName(req),

        status,

        code: getSafeErrorCode(normalized),

        errorName: safeDiagnosticString(normalized.name),

        retryable: normalized.retryable === true,
    });
}

function defaultLogger(record) {
    if (record.level === 'error') {
        console.error(record);
        return;
    }

    console.warn(record);
}

/* ============================================================================
 * 12. LOGGER CONFIGURATION
 * ============================================================================
 */

function resolveLogger(logger) {
    if (logger === undefined || logger === null) {
        return defaultLogger;
    }

    if (typeof logger === 'function') {
        return logger;
    }

    if (
        typeof logger === 'object' &&
        typeof logger.error === 'function' &&
        typeof logger.warn === 'function'
    ) {
        return (record) => {
            if (record.level === 'error') {
                logger.error(record);
            } else {
                logger.warn(record);
            }
        };
    }

    throw new TypeError(
        'logger must be a function or provide error() and warn() methods.'
    );
}

/* ============================================================================
 * 13. RESPONSE HELPERS
 * ============================================================================
 */

function setRequestIdHeader(res, headerName, requestId) {
    if (
        !res ||
        typeof res.setHeader !== 'function' ||
        res.headersSent
    ) {
        return;
    }

    res.setHeader(headerName, requestId);
}

function sendJSON(res, status, body) {
    if (typeof res.status === 'function' &&
        typeof res.json === 'function') {
        return res.status(status).json(body);
    }

    if (
        typeof res.statusCode === 'number' &&
        typeof res.end === 'function'
    ) {
        res.statusCode = status;

        if (typeof res.setHeader === 'function') {
            res.setHeader(
                'Content-Type',
                'application/json; charset=utf-8'
            );
        }

        return res.end(JSON.stringify(body));
    }

    throw new TypeError(
        'Response object does not support JSON responses.'
    );
}

/* ============================================================================
 * 14. MIDDLEWARE FACTORY
 * ============================================================================
 */

/**
 * Creates Express-compatible error middleware.
 *
 * Usage:
 *
 * app.use(createErrorNormalizer());
 *
 * This middleware must be registered after application routes.
 */
export function createErrorNormalizer(options = {}) {
    assertOptions(options);

    const environment = readEnvironment(
        options.environment
    );

    const includeStack = readBoolean(
        options.includeStack,
        false,
        'includeStack'
    );

    const includeDetails = readBoolean(
        options.includeDetails,
        false,
        'includeDetails'
    );

    const includeRequestId = readBoolean(
        options.includeRequestId,
        true,
        'includeRequestId'
    );

    const logClientErrors = readBoolean(
        options.logClientErrors,
        false,
        'logClientErrors'
    );

    const logServerErrors = readBoolean(
        options.logServerErrors,
        true,
        'logServerErrors'
    );

    const trustIncomingRequestId = readBoolean(
        options.trustIncomingRequestId,
        false,
        'trustIncomingRequestId'
    );

    const headerName = normalizeHeaderName(
        options.requestIdHeader ??
        ERROR_NORMALIZER_DEFAULTS.requestIdHeader
    );

    const logger = resolveLogger(options.logger);

    const onError = options.onError;

    if (onError !== undefined) {
        assertFunction(onError, 'onError');
    }

    const middleware = function errorNormalizer(
        error,
        req,
        res,
        next
    ) {
        if (!error) {
            return next();
        }

        /*
         * If the response has already started, Express must retain
         * responsibility for handling the partially-sent response.
         */
        if (res.headersSent) {
            return next(error);
        }

        let requestId;

        try {
            requestId = attachRequestId(req, {
                trustIncomingRequestId,
            });
        } catch {
            requestId = randomUUID();
        }

        setRequestIdHeader(
            res,
            headerName,
            requestId
        );

        const normalized = normalizeError(error);

        const code = getSafeErrorCode(normalized);

        const status =
            Number.isInteger(normalized.status) &&
            normalized.status >= 400 &&
            normalized.status <= 599
                ? normalized.status
                : getStatusFromCode(code);

        const isServerError = status >= 500;

        const shouldLog =
            (isServerError && logServerErrors) ||
            (!isServerError && logClientErrors);

        if (shouldLog) {
            const record = createLogRecord(
                normalized,
                req,
                requestId,
                status
            );

            try {
                logger(record);
            } catch {
                /*
                 * Logging failures must never interrupt HTTP
                 * error handling or expose additional error details.
                 */
            }
        }

        if (onError) {
            try {
                onError({
                    error: normalized,
                    requestId,
                    status,
                    method: safeRequestMethod(req?.method),
                    route: safeRouteName(req),
                });
            } catch {
                /*
                 * Observability callbacks are isolated from the
                 * primary HTTP response path.
                 */
            }
        }

        const normalizedResponse = normalizeErrorForResponse(
            normalized,
            {
                environment,
                includeDetails,
                includeStack,
            }
        );

        const body = normalizedResponse.body;

        if (includeRequestId) {
            body.requestId = requestId;
        }

        return sendJSON(
            res,
            normalizedResponse.status,
            body
        );
    };

    Object.defineProperty(middleware, 'version', {
        value: ERROR_NORMALIZER_VERSION,
        enumerable: true,
    });

    return middleware;
}

/* ============================================================================
 * 15. DEFAULT MIDDLEWARE INSTANCE
 * ============================================================================
 */

/**
 * Default production-safe middleware.
 *
 * Register this after all Express routes and other application
 * middleware that may pass errors to next(error).
 */
export const errorNormalizer = createErrorNormalizer();

/* ============================================================================
 * 16. MIDDLEWARE METADATA
 * ============================================================================
 */

export const ERROR_NORMALIZER_METADATA = Object.freeze({
    name: 'MedOrbitsOpenAIErrorNormalizer',

    version: ERROR_NORMALIZER_VERSION,

    framework: 'express-compatible',

    module: 'esm',

    requestBodyLogging: false,

    responseBodyLogging: false,

    credentialExposure: false,

    rawProviderMessageExposure: false,

    productionStackExposure: false,

    supportsRequestCorrelation: true,

    supportsDependencyInjectedLogger: true,

    supportsCustomErrorCallback: true,

    supportsAlreadySentResponseHandling: true,
});

/* ============================================================================
 * 17. DEFAULT EXPORT
 * ============================================================================
 */

const errorNormalizerModule = Object.freeze({
    ERROR_NORMALIZER_VERSION,

    ERROR_NORMALIZER_DEFAULTS,

    ERROR_HTTP_STATUS,

    ERROR_CODES,

    ERROR_NORMALIZER_METADATA,

    validateRequestId,

    getRequestId,

    attachRequestId,

    normalizeError,

    normalizeErrorForResponse,

    createErrorNormalizer,

    errorNormalizer,
});

export default errorNormalizerModule;

/* ============================================================================
 * END OF FILE
 * ============================================================================
 */
