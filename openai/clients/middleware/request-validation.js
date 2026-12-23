/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI REQUEST VALIDATION MIDDLEWARE
 * File: /openai/clients/middleware/request-validation.js
 * Version: 8.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-REQUEST-VALIDATION-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 * Framework: Express 4 compatible
 *
 * RESPONSIBILITIES
 *   - Request body validation
 *   - Query parameter validation
 *   - Route parameter validation
 *   - Header validation
 *   - Schema-driven field validation
 *   - Type checking and controlled coercion
 *   - Unknown-field rejection
 *   - Nested object and array validation
 *   - Custom synchronous and asynchronous validation
 *   - Safe validation error reporting
 *   - Validated request data isolation
 *   - Integration with canonical OpenAI errors
 *
 * SECURITY
 *   - Treat all incoming request data as untrusted.
 *   - Reject unexpected fields by default.
 *   - Never log request bodies or credentials.
 *   - Never expose raw validation exceptions.
 *   - Limit nesting, field counts, and string lengths.
 *   - Never execute user-supplied functions from request data.
 *   - Never silently coerce values unless explicitly configured.
 *   - Never modify the original request body or query object.
 *
 * USAGE
 *
 *   import {
 *     validateRequest,
 *   } from './middleware/request-validation.js';
 *
 *   router.post('/example', validateRequest({
 *     body: {
 *       name: { type: 'string', required: true, maxLength: 100 },
 *       email: { type: 'email', required: true },
 *     },
 *   }), controller);
 *
 * =============================================================================
 */

import {
    OpenAIValidationError,
} from '../client.errors.js';

// =============================================================================
// 1. VERSION
// =============================================================================

export const REQUEST_VALIDATION_VERSION = '8.0.0';

// =============================================================================
// 2. DEFAULT CONFIGURATION
// =============================================================================

export const REQUEST_VALIDATION_DEFAULTS = Object.freeze({
    enabled: true,

    unknownFields: 'reject',

    validateBody: true,
    validateQuery: true,
    validateParams: true,
    validateHeaders: true,

    attachValidatedData: true,

    validatedProperty: 'validated',

    allowEmptyBody: true,
    allowUnknownSources: false,

    maxDepth: 8,
    maxFields: 200,
    maxArrayLength: 100,
    maxStringLength: 16_384,
    maxValidationErrors: 50,

    stopAtFirstError: false,

    coerceTypes: false,
    trimStrings: false,

    exposeFieldPaths: true,

    allowCustomValidators: true,
    allowAsyncValidators: true,

    strictObjects: true,
    rejectPrototypeKeys: true,
});

// =============================================================================
// 3. SOURCE REGISTRY
// =============================================================================

export const REQUEST_VALIDATION_SOURCES = Object.freeze([
    'body',
    'query',
    'params',
    'headers',
]);

// =============================================================================
// 4. ERROR CODES
// =============================================================================

export const REQUEST_VALIDATION_ERROR_CODES = Object.freeze({
    INVALID_OPTIONS: 'REQUEST_VALIDATION_INVALID_OPTIONS',
    INVALID_SCHEMA: 'REQUEST_VALIDATION_INVALID_SCHEMA',
    INVALID_SOURCE: 'REQUEST_VALIDATION_INVALID_SOURCE',
    REQUIRED: 'REQUEST_VALIDATION_REQUIRED',
    TYPE: 'REQUEST_VALIDATION_TYPE',
    FORMAT: 'REQUEST_VALIDATION_FORMAT',
    RANGE: 'REQUEST_VALIDATION_RANGE',
    LENGTH: 'REQUEST_VALIDATION_LENGTH',
    PATTERN: 'REQUEST_VALIDATION_PATTERN',
    ENUM: 'REQUEST_VALIDATION_ENUM',
    UNKNOWN_FIELD: 'REQUEST_VALIDATION_UNKNOWN_FIELD',
    INVALID_OBJECT: 'REQUEST_VALIDATION_INVALID_OBJECT',
    INVALID_ARRAY: 'REQUEST_VALIDATION_INVALID_ARRAY',
    CUSTOM: 'REQUEST_VALIDATION_CUSTOM',
    TOO_MANY_FIELDS: 'REQUEST_VALIDATION_TOO_MANY_FIELDS',
    TOO_DEEP: 'REQUEST_VALIDATION_TOO_DEEP',
    TOO_LARGE: 'REQUEST_VALIDATION_TOO_LARGE',
    INTERNAL: 'REQUEST_VALIDATION_INTERNAL',
});

// =============================================================================
// 5. VALIDATION ERROR CLASS
// =============================================================================

export class RequestValidationError extends OpenAIValidationError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            status: 400,
            field: options.field,
            path: options.path,
            metadata: {
                validation: true,
                source: options.source,
                errors: options.errors,
            },
        });

        this.name = 'RequestValidationError';
        this.code = REQUEST_VALIDATION_ERROR_CODES.INVALID_SOURCE;
        this.status = 400;

        this.source = options.source;
        this.errors = options.errors ?? [];
    }

    toJSON() {
        return {
            ...super.toJSON(),
            source: this.source,
            errors: this.errors,
        };
    }
}

// =============================================================================
// 6. INTERNAL UTILITIES
// =============================================================================

const PROTOTYPE_KEYS = new Set([
    '__proto__',
    'prototype',
    'constructor',
]);

const EMAIL_PATTERN =
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ISO_DATE_PATTERN =
    /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value) {
    if (value === null || typeof value !== 'object') {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
}

function isSafeInteger(value) {
    return Number.isSafeInteger(value);
}

function normalizePath(parts) {
    return parts
        .filter((part) => part !== undefined && part !== '')
        .map(String)
        .join('.');
}

function createIssue({
    code,
    message,
    path,
    source,
}) {
    return Object.freeze({
        code,
        message,
        path,
        source,
    });
}

function safeMessage(value, fallback = 'Invalid value.') {
    if (typeof value !== 'string') {
        return fallback;
    }

    const normalized = value
        .replace(/[\r\n\t]/g, ' ')
        .trim();

    return normalized.slice(0, 300) || fallback;
}

function assertPositiveInteger(value, name) {
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new TypeError(
            `${name} must be a positive safe integer.`,
        );
    }
}

function validateOptions(options = {}) {
    if (!isPlainObject(options)) {
        throw new TypeError(
            'Request validation options must be a plain object.',
        );
    }

    const allowed = new Set(
        Object.keys(REQUEST_VALIDATION_DEFAULTS),
    );

    for (const key of Object.keys(options)) {
        if (!allowed.has(key)) {
            throw new TypeError(
                `Unsupported request validation option: ${key}`,
            );
        }
    }

    const result = {
        ...REQUEST_VALIDATION_DEFAULTS,
        ...options,
    };

    for (const key of [
        'enabled',
        'validateBody',
        'validateQuery',
        'validateParams',
        'validateHeaders',
        'attachValidatedData',
        'allowEmptyBody',
        'allowUnknownSources',
        'stopAtFirstError',
        'coerceTypes',
        'trimStrings',
        'exposeFieldPaths',
        'allowCustomValidators',
        'allowAsyncValidators',
        'strictObjects',
        'rejectPrototypeKeys',
    ]) {
        if (typeof result[key] !== 'boolean') {
            throw new TypeError(
                `Option "${key}" must be a boolean.`,
            );
        }
    }

    for (const key of [
        'maxDepth',
        'maxFields',
        'maxArrayLength',
        'maxStringLength',
        'maxValidationErrors',
    ]) {
        assertPositiveInteger(result[key], key);
    }

    if (
        !['reject', 'strip'].includes(result.unknownFields)
    ) {
        throw new TypeError(
            'unknownFields must be "reject" or "strip".',
        );
    }

    if (
        typeof result.validatedProperty !== 'string' ||
        !/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(
            result.validatedProperty,
        )
    ) {
        throw new TypeError(
            'validatedProperty must be a valid property name.',
        );
    }

    return Object.freeze(result);
}

// =============================================================================
// 7. SCHEMA VALIDATION
// =============================================================================

const ALLOWED_RULE_KEYS = new Set([
    'type',
    'required',
    'nullable',
    'default',
    'enum',
    'const',
    'pattern',
    'min',
    'max',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'minItems',
    'maxItems',
    'items',
    'properties',
    'additionalProperties',
    'unknownFields',
    'coerce',
    'trim',
    'lowercase',
    'uppercase',
    'email',
    'uuid',
    'date',
    'format',
    'validate',
    'description',
    'allowEmpty',
]);

const SUPPORTED_TYPES = new Set([
    'any',
    'string',
    'number',
    'integer',
    'boolean',
    'email',
    'uuid',
    'date',
    'object',
    'array',
]);

function normalizeRule(rule, fieldName) {
    if (typeof rule === 'string') {
        rule = { type: rule };
    }

    if (!isPlainObject(rule)) {
        throw new TypeError(
            `Invalid validation rule for "${fieldName}".`,
        );
    }

    for (const key of Object.keys(rule)) {
        if (!ALLOWED_RULE_KEYS.has(key)) {
            throw new TypeError(
                `Unsupported rule "${key}" for "${fieldName}".`,
            );
        }
    }

    const normalized = {
        type: 'any',
        required: false,
        nullable: false,
        ...rule,
    };

    if (!SUPPORTED_TYPES.has(normalized.type)) {
        throw new TypeError(
            `Unsupported type "${normalized.type}" for "${fieldName}".`,
        );
    }

    if (
        typeof normalized.required !== 'boolean' ||
        typeof normalized.nullable !== 'boolean'
    ) {
        throw new TypeError(
            `Invalid required or nullable setting for "${fieldName}".`,
        );
    }

    if (
        normalized.pattern !== undefined &&
        !(normalized.pattern instanceof RegExp)
    ) {
        throw new TypeError(
            `Pattern for "${fieldName}" must be a RegExp.`,
        );
    }

    if (
        normalized.enum !== undefined &&
        (
            !Array.isArray(normalized.enum) ||
            normalized.enum.length === 0
        )
    ) {
        throw new TypeError(
            `Enum for "${fieldName}" must be a non-empty array.`,
        );
    }

    if (
        normalized.properties !== undefined &&
        !isPlainObject(normalized.properties)
    ) {
        throw new TypeError(
            `Properties for "${fieldName}" must be a plain object.`,
        );
    }

    if (
        normalized.items !== undefined &&
        !isPlainObject(normalized.items) &&
        typeof normalized.items !== 'string'
    ) {
        throw new TypeError(
            `Items rule for "${fieldName}" must be a validation rule.`,
        );
    }

    if (
        normalized.validate !== undefined &&
        typeof normalized.validate !== 'function'
    ) {
        throw new TypeError(
            `Custom validator for "${fieldName}" must be a function.`,
        );
    }

    for (const key of [
        'min',
        'max',
        'minimum',
        'maximum',
        'minLength',
        'maxLength',
        'minItems',
        'maxItems',
    ]) {
        if (
            normalized[key] !== undefined &&
            (
                typeof normalized[key] !== 'number' ||
                !Number.isFinite(normalized[key])
            )
        ) {
            throw new TypeError(
                `Rule "${key}" for "${fieldName}" must be a finite number.`,
            );
        }
    }

    return normalized;
}

export function validateRequestSchema(schema) {
    if (!isPlainObject(schema)) {
        throw new TypeError(
            'Request schema must be a plain object.',
        );
    }

    for (const source of Object.keys(schema)) {
        if (!REQUEST_VALIDATION_SOURCES.includes(source)) {
            throw new TypeError(
                `Unsupported request schema source: ${source}`,
            );
        }

        if (!isPlainObject(schema[source])) {
            throw new TypeError(
                `Schema source "${source}" must be a plain object.`,
            );
        }

        for (const [field, rule] of Object.entries(schema[source])) {
            if (
                PROTOTYPE_KEYS.has(field)
            ) {
                throw new TypeError(
                    `Unsafe schema field: ${field}`,
                );
            }

            normalizeRule(rule, `${source}.${field}`);
        }
    }

    return true;
}

// =============================================================================
// 8. TYPE COERCION
// =============================================================================

function coerceValue(value, type) {
    if (typeof value !== 'string') {
        return value;
    }

    switch (type) {
        case 'number': {
            if (!value.trim()) {
                return value;
            }

            const parsed = Number(value);

            return Number.isFinite(parsed)
                ? parsed
                : value;
        }

        case 'integer': {
            if (!/^-?\d+$/.test(value.trim())) {
                return value;
            }

            const parsed = Number(value);

            return Number.isSafeInteger(parsed)
                ? parsed
                : value;
        }

        case 'boolean': {
            const normalized = value.trim().toLowerCase();

            if (normalized === 'true' || normalized === '1') {
                return true;
            }

            if (normalized === 'false' || normalized === '0') {
                return false;
            }

            return value;
        }

        default:
            return value;
    }
}

// =============================================================================
// 9. INPUT VALIDATION ENGINE
// =============================================================================

function createValidationState(source, options) {
    return {
        source,
        options,
        errors: [],
        fieldCount: 0,
    };
}

function addIssue(state, issue) {
    if (
        state.errors.length >=
        state.options.maxValidationErrors
    ) {
        return;
    }

    state.errors.push(issue);
}

function checkLength(value, rule, state, path) {
    const length = value.length;

    if (
        rule.minLength !== undefined &&
        length < rule.minLength
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.LENGTH,
            message: 'Value is shorter than the allowed minimum.',
            path,
            source: state.source,
        }));
    }

    if (
        rule.maxLength !== undefined &&
        length > rule.maxLength
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.LENGTH,
            message: 'Value exceeds the allowed maximum length.',
            path,
            source: state.source,
        }));
    }
}

function validateString(value, rule, state, path) {
    let output = value;

    if (rule.trim || state.options.trimStrings) {
        output = output.trim();
    }

    if (rule.lowercase) {
        output = output.toLowerCase();
    }

    if (rule.uppercase) {
        output = output.toUpperCase();
    }

    if (output.length > state.options.maxStringLength) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TOO_LARGE,
            message: 'String exceeds the maximum permitted size.',
            path,
            source: state.source,
        }));

        return output;
    }

    if (
        rule.allowEmpty !== true &&
        output.length === 0
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.REQUIRED,
            message: 'Value cannot be empty.',
            path,
            source: state.source,
        }));
    }

    if (
        rule.minLength !== undefined ||
        rule.maxLength !== undefined
    ) {
        checkLength(output, rule, state, path);
    }

    if (
        rule.pattern instanceof RegExp
    ) {
        rule.pattern.lastIndex = 0;

        if (!rule.pattern.test(output)) {
            addIssue(state, createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.PATTERN,
                message: 'Value does not match the required format.',
                path,
                source: state.source,
            }));
        }
    }

    if (
        (rule.type === 'email' || rule.email === true) &&
        !EMAIL_PATTERN.test(output)
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.FORMAT,
            message: 'A valid email address is required.',
            path,
            source: state.source,
        }));
    }

    if (
        (rule.type === 'uuid' || rule.uuid === true) &&
        !UUID_PATTERN.test(output)
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.FORMAT,
            message: 'A valid UUID is required.',
            path,
            source: state.source,
        }));
    }

    if (
        (rule.type === 'date' || rule.date === true) &&
        (
            !ISO_DATE_PATTERN.test(output) ||
            Number.isNaN(Date.parse(`${output}T00:00:00.000Z`)) ||
            new Date(`${output}T00:00:00.000Z`)
                .toISOString()
                .slice(0, 10) !== output
        )
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.FORMAT,
            message: 'A valid ISO date (YYYY-MM-DD) is required.',
            path,
            source: state.source,
        }));
    }

    return output;
}

function validateNumber(value, rule, state, path) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TYPE,
            message: 'A finite number is required.',
            path,
            source: state.source,
        }));

        return value;
    }

    if (
        rule.type === 'integer' &&
        !Number.isSafeInteger(value)
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TYPE,
            message: 'A safe integer is required.',
            path,
            source: state.source,
        }));
    }

    const minimum = rule.minimum ?? rule.min;
    const maximum = rule.maximum ?? rule.max;

    if (
        minimum !== undefined &&
        value < minimum
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.RANGE,
            message: 'Value is below the permitted minimum.',
            path,
            source: state.source,
        }));
    }

    if (
        maximum !== undefined &&
        value > maximum
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.RANGE,
            message: 'Value exceeds the permitted maximum.',
            path,
            source: state.source,
        }));
    }

    return value;
}

function validateArray(value, rule, state, path, depth) {
    if (!Array.isArray(value)) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.INVALID_ARRAY,
            message: 'An array is required.',
            path,
            source: state.source,
        }));

        return value;
    }

    if (value.length > state.options.maxArrayLength) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TOO_LARGE,
            message: 'Array exceeds the maximum permitted size.',
            path,
            source: state.source,
        }));

        return value;
    }

    if (
        rule.minItems !== undefined &&
        value.length < rule.minItems
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.LENGTH,
            message: 'Array contains fewer items than permitted.',
            path,
            source: state.source,
        }));
    }

    if (
        rule.maxItems !== undefined &&
        value.length > rule.maxItems
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.LENGTH,
            message: 'Array contains more items than permitted.',
            path,
            source: state.source,
        }));
    }

    if (!rule.items) {
        return value.slice();
    }

    const itemRule = normalizeRule(rule.items, `${path}[]`);

    return value.map((item, index) => {
        return validateValue(
            item,
            itemRule,
            state,
            `${path}.${index}`,
            depth + 1,
        );
    });
}

function validateObject(value, rule, state, path, depth) {
    if (!isPlainObject(value)) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.INVALID_OBJECT,
            message: 'A plain object is required.',
            path,
            source: state.source,
        }));

        return value;
    }

    if (!rule.properties) {
        if (state.options.strictObjects) {
            return validateUnknownObject(
                value,
                state,
                path,
                rule.unknownFields,
            );
        }

        return { ...value };
    }

    return validateFields(
        value,
        rule.properties,
        state,
        path,
        depth + 1,
        rule.unknownFields,
    );
}

function validateUnknownObject(value, state, path, policy) {
    const output = Object.create(null);

    for (const key of Object.keys(value)) {
        if (
            state.options.rejectPrototypeKeys &&
            PROTOTYPE_KEYS.has(key)
        ) {
            addIssue(state, createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.INVALID_OBJECT,
                message: 'Unsafe object property.',
                path: normalizePath([path, key]),
                source: state.source,
            }));

            continue;
        }

        if (policy === 'strip' || state.options.unknownFields === 'strip') {
            continue;
        }

        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.UNKNOWN_FIELD,
            message: 'Unexpected field.',
            path: normalizePath([path, key]),
            source: state.source,
        }));
    }

    return output;
}

function validateValue(value, rule, state, path, depth = 0) {
    if (depth > state.options.maxDepth) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TOO_DEEP,
            message: 'Maximum object nesting depth exceeded.',
            path,
            source: state.source,
        }));

        return undefined;
    }

    if (value === undefined) {
        if (hasOwn(rule, 'default')) {
            return rule.default;
        }

        if (rule.required) {
            addIssue(state, createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.REQUIRED,
                message: 'Required field is missing.',
                path,
                source: state.source,
            }));
        }

        return undefined;
    }

    if (value === null) {
        if (rule.nullable) {
            return null;
        }

        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TYPE,
            message: 'Null is not permitted.',
            path,
            source: state.source,
        }));

        return null;
    }

    state.fieldCount += 1;

    if (state.fieldCount > state.options.maxFields) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.TOO_MANY_FIELDS,
            message: 'Request contains too many fields.',
            path,
            source: state.source,
        }));

        return undefined;
    }

    let output = value;

    const shouldCoerce =
        rule.coerce === true ||
        state.options.coerceTypes;

    if (
        shouldCoerce &&
        ['number', 'integer', 'boolean'].includes(rule.type)
    ) {
        output = coerceValue(output, rule.type);
    }

    switch (rule.type) {
        case 'string':
        case 'email':
        case 'uuid':
        case 'date': {
            if (typeof output !== 'string') {
                addIssue(state, createIssue({
                    code: REQUEST_VALIDATION_ERROR_CODES.TYPE,
                    message: 'A string value is required.',
                    path,
                    source: state.source,
                }));

                break;
            }

            output = validateString(
                output,
                rule,
                state,
                path,
            );

            break;
        }

        case 'number':
        case 'integer': {
            output = validateNumber(
                output,
                rule,
                state,
                path,
            );

            break;
        }

        case 'boolean': {
            if (typeof output !== 'boolean') {
                addIssue(state, createIssue({
                    code: REQUEST_VALIDATION_ERROR_CODES.TYPE,
                    message: 'A boolean value is required.',
                    path,
                    source: state.source,
                }));
            }

            break;
        }

        case 'object': {
            output = validateObject(
                output,
                rule,
                state,
                path,
                depth,
            );

            break;
        }

        case 'array': {
            output = validateArray(
                output,
                rule,
                state,
                path,
                depth,
            );

            break;
        }

        case 'any': {
            if (
                typeof output === 'string' &&
                output.length > state.options.maxStringLength
            ) {
                addIssue(state, createIssue({
                    code: REQUEST_VALIDATION_ERROR_CODES.TOO_LARGE,
                    message: 'String exceeds the maximum permitted size.',
                    path,
                    source: state.source,
                }));
            }

            break;
        }

        default:
            addIssue(state, createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.INVALID_SCHEMA,
                message: 'Unsupported validation rule.',
                path,
                source: state.source,
            }));
    }

    if (
        rule.enum &&
        !rule.enum.some((allowed) => Object.is(allowed, output))
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.ENUM,
            message: 'Value is not an allowed option.',
            path,
            source: state.source,
        }));
    }

    if (
        hasOwn(rule, 'const') &&
        !Object.is(rule.const, output)
    ) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.ENUM,
            message: 'Value does not match the required constant.',
            path,
            source: state.source,
        }));
    }

    return output;
}

// =============================================================================
// 10. FIELD VALIDATION
// =============================================================================

function validateFields(
    input,
    schema,
    state,
    parentPath = '',
    depth = 0,
    unknownPolicy,
) {
    if (!isPlainObject(input)) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.INVALID_OBJECT,
            message: 'Request data must be a plain object.',
            path: parentPath,
            source: state.source,
        }));

        return Object.create(null);
    }

    const output = Object.create(null);
    const schemaKeys = new Set(Object.keys(schema));

    for (const key of Object.keys(input)) {
        if (
            state.options.rejectPrototypeKeys &&
            PROTOTYPE_KEYS.has(key)
        ) {
            addIssue(state, createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.INVALID_OBJECT,
                message: 'Unsafe object property.',
                path: normalizePath([parentPath, key]),
                source: state.source,
            }));

            continue;
        }

        if (!schemaKeys.has(key)) {
            const policy =
                unknownPolicy ?? state.options.unknownFields;

            if (policy === 'reject') {
                addIssue(state, createIssue({
                    code: REQUEST_VALIDATION_ERROR_CODES.UNKNOWN_FIELD,
                    message: 'Unexpected field.',
                    path: normalizePath([parentPath, key]),
                    source: state.source,
                }));
            }

            continue;
        }
    }

    for (const [key, rawRule] of Object.entries(schema)) {
        const rule = normalizeRule(
            rawRule,
            normalizePath([parentPath, key]),
        );

        const descriptor = Object.getOwnPropertyDescriptor(
            input,
            key,
        );

        if (
            descriptor &&
            !hasOwn(descriptor, 'value')
        ) {
            addIssue(state, createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.INVALID_OBJECT,
                message: 'Accessor properties are not permitted.',
                path: normalizePath([parentPath, key]),
                source: state.source,
            }));

            continue;
        }

        const inputValue = descriptor?.value;

        if (
            state.options.stopAtFirstError &&
            state.errors.length > 0
        ) {
            break;
        }

        if (
            inputValue === undefined &&
            !hasOwn(input, key)
        ) {
            if (hasOwn(rule, 'default')) {
                output[key] = rule.default;
            } else if (rule.required) {
                addIssue(state, createIssue({
                    code: REQUEST_VALIDATION_ERROR_CODES.REQUIRED,
                    message: 'Required field is missing.',
                    path: normalizePath([parentPath, key]),
                    source: state.source,
                }));
            }

            continue;
        }

        const validated = validateValue(
            inputValue,
            rule,
            state,
            normalizePath([parentPath, key]),
            depth,
        );

        if (validated !== undefined) {
            output[key] = validated;
        }
    }

    return output;
}

// =============================================================================
// 11. CUSTOM VALIDATORS
// =============================================================================

async function runCustomValidators(
    validated,
    schema,
    source,
    options,
) {
    if (!options.allowCustomValidators) {
        return [];
    }

    const errors = [];

    for (const [field, rawRule] of Object.entries(schema)) {
        const rule = normalizeRule(rawRule, field);

        if (typeof rule.validate !== 'function') {
            continue;
        }

        if (!options.allowAsyncValidators) {
            const result = rule.validate(validated[field], {
                source,
                field,
                data: validated,
            });

            if (
                result &&
                typeof result.then === 'function'
            ) {
                throw new TypeError(
                    'Asynchronous validators are disabled.',
                );
            }

            if (result !== true && result !== undefined) {
                errors.push(createIssue({
                    code: REQUEST_VALIDATION_ERROR_CODES.CUSTOM,
                    message: typeof result === 'string'
                        ? safeMessage(result)
                        : 'Custom validation failed.',
                    path: field,
                    source,
                }));
            }

            continue;
        }

        const result = await rule.validate(validated[field], {
            source,
            field,
            data: validated,
        });

        if (result !== true && result !== undefined) {
            errors.push(createIssue({
                code: REQUEST_VALIDATION_ERROR_CODES.CUSTOM,
                message: typeof result === 'string'
                    ? safeMessage(result)
                    : 'Custom validation failed.',
                path: field,
                source,
            }));
        }
    }

    return errors;
}

// =============================================================================
// 12. SOURCE VALIDATION
// =============================================================================

function getRequestSource(request, source) {
    switch (source) {
        case 'body':
            return request.body;

        case 'query':
            return request.query;

        case 'params':
            return request.params;

        case 'headers':
            return request.headers;

        default:
            return undefined;
    }
}

function normalizeHeaders(headers) {
    if (!headers || typeof headers !== 'object') {
        return Object.create(null);
    }

    const output = Object.create(null);

    for (const [key, value] of Object.entries(headers)) {
        output[key.toLowerCase()] = value;
    }

    return output;
}

function normalizeSourceData(source, value, options) {
    if (source === 'headers') {
        return normalizeHeaders(value);
    }

    if (
        value === undefined &&
        source === 'body' &&
        options.allowEmptyBody
    ) {
        return Object.create(null);
    }

    if (!isPlainObject(value)) {
        return value;
    }

    return value;
}

// =============================================================================
// 13. VALIDATION EXECUTION
// =============================================================================

export async function validateRequestData({
    data,
    schema,
    source = 'body',
    options = {},
} = {}) {
    if (!REQUEST_VALIDATION_SOURCES.includes(source)) {
        throw new TypeError(
            `Unsupported request source: ${source}`,
        );
    }

    const config = validateOptions(options);

    if (!isPlainObject(schema)) {
        throw new TypeError(
            'A plain object schema is required.',
        );
    }

    const state = createValidationState(
        source,
        config,
    );

    const input = normalizeSourceData(
        source,
        data,
        config,
    );

    if (!isPlainObject(input)) {
        addIssue(state, createIssue({
            code: REQUEST_VALIDATION_ERROR_CODES.INVALID_OBJECT,
            message: 'Request data must be a plain object.',
            path: '',
            source,
        }));

        return {
            valid: false,
            data: Object.create(null),
            errors: state.errors,
        };
    }

    const validated = validateFields(
        input,
        schema,
        state,
    );

    const customErrors = await runCustomValidators(
        validated,
        schema,
        source,
        config,
    );

    for (const error of customErrors) {
        addIssue(state, error);
    }

    return {
        valid: state.errors.length === 0,
        data: validated,
        errors: state.errors,
    };
}

// =============================================================================
// 14. REQUEST VALIDATION ERROR CREATION
// =============================================================================

function createValidationError(source, errors) {
    const firstError = errors[0];

    const safeErrors = errors.map((error) => ({
        code: error.code,
        message: error.message,
        ...(error.path
            ? { path: error.path }
            : {}),
        source: error.source,
    }));

    return new RequestValidationError(
        `Request ${source} validation failed.`,
        {
            source,
            field: firstError?.path,
            path: firstError?.path,
            errors: safeErrors,
        },
    );
}

// =============================================================================
// 15. MAIN REQUEST VALIDATION MIDDLEWARE
// =============================================================================

export function createRequestValidationMiddleware(
    schema,
    options = {},
) {
    const config = validateOptions(options);

    validateRequestSchema(schema);

    return async function requestValidationMiddleware(
        request,
        response,
        next,
    ) {
        if (typeof next !== 'function') {
            throw new TypeError(
                'Request validation requires an Express next function.',
            );
        }

        if (!config.enabled) {
            return next();
        }

        if (!request || typeof request !== 'object') {
            return next(
                new TypeError('Invalid Express request object.'),
            );
        }

        const validated = Object.create(null);

        const sourceSettings = {
            body: config.validateBody,
            query: config.validateQuery,
            params: config.validateParams,
            headers: config.validateHeaders,
        };

        try {
            for (const source of REQUEST_VALIDATION_SOURCES) {
                const sourceSchema = schema[source];

                if (!sourceSchema) {
                    if (
                        !config.allowUnknownSources &&
                        schema[source] !== undefined
                    ) {
                        throw new TypeError(
                            `Unsupported schema source: ${source}`,
                        );
                    }

                    continue;
                }

                if (!sourceSettings[source]) {
                    continue;
                }

                const result = await validateRequestData({
                    data: getRequestSource(request, source),
                    schema: sourceSchema,
                    source,
                    options: config,
                });

                if (!result.valid) {
                    return next(
                        createValidationError(
                            source,
                            result.errors,
                        ),
                    );
                }

                validated[source] = result.data;
            }

            if (config.attachValidatedData) {
                Object.defineProperty(
                    request,
                    config.validatedProperty,
                    {
                        configurable: true,
                        enumerable: false,
                        writable: false,
                        value: Object.freeze(validated),
                    },
                );
            }

            return next();
        } catch (error) {
            if (error instanceof OpenAIValidationError) {
                return next(error);
            }

            return next(
                new RequestValidationError(
                    'Request validation could not be completed.',
                    {
                        source: 'request',
                        errors: [{
                            code: REQUEST_VALIDATION_ERROR_CODES.INTERNAL,
                            message: 'Internal request validation failure.',
                            source: 'request',
                        }],
                        cause: error,
                    },
                ),
            );
        }
    };
}

// =============================================================================
// 16. CONVENIENCE MIDDLEWARE FACTORIES
// =============================================================================

export function validateRequest(schema, options = {}) {
    return createRequestValidationMiddleware(
        schema,
        options,
    );
}

export function validateBody(schema, options = {}) {
    return createRequestValidationMiddleware(
        { body: schema },
        options,
    );
}

export function validateQuery(schema, options = {}) {
    return createRequestValidationMiddleware(
        { query: schema },
        options,
    );
}

export function validateParams(schema, options = {}) {
    return createRequestValidationMiddleware(
        { params: schema },
        options,
    );
}

export function validateHeaders(schema, options = {}) {
    return createRequestValidationMiddleware(
        { headers: schema },
        options,
    );
}

// =============================================================================
// 17. VALIDATED REQUEST ACCESS
// =============================================================================

export function getValidatedRequest(request) {
    if (!request || typeof request !== 'object') {
        return null;
    }

    return request.validated ?? null;
}

export function getValidatedBody(request) {
    return request?.validated?.body ?? null;
}

export function getValidatedQuery(request) {
    return request?.validated?.query ?? null;
}

export function getValidatedParams(request) {
    return request?.validated?.params ?? null;
}

export function getValidatedHeaders(request) {
    return request?.validated?.headers ?? null;
}

// =============================================================================
// 18. VALIDATION METADATA
// =============================================================================

export const REQUEST_VALIDATION_METADATA = Object.freeze({
    name: 'MedOrbits OpenAI Request Validation',
    version: REQUEST_VALIDATION_VERSION,
    runtime: 'Node.js >= 22.19.0',
    moduleSystem: 'ESM',
    framework: 'Express 4 compatible',

    dependencies: Object.freeze([
        '../client.errors.js',
    ]),

    capabilities: Object.freeze([
        'body-validation',
        'query-validation',
        'parameter-validation',
        'header-validation',
        'schema-validation',
        'nested-object-validation',
        'array-validation',
        'controlled-type-coercion',
        'custom-validation',
        'unknown-field-rejection',
        'validated-data-isolation',
        'structured-validation-errors',
    ]),

    security: Object.freeze([
        'untrusted-input-validation',
        'prototype-key-rejection',
        'bounded-nesting',
        'bounded-field-count',
        'bounded-array-size',
        'bounded-string-size',
        'no-request-body-logging',
        'no-original-request-mutation',
    ]),
});

// =============================================================================
// 19. DEFAULT EXPORT
// =============================================================================

const requestValidationModule = Object.freeze({
    REQUEST_VALIDATION_VERSION,
    REQUEST_VALIDATION_DEFAULTS,
    REQUEST_VALIDATION_SOURCES,
    REQUEST_VALIDATION_ERROR_CODES,
    REQUEST_VALIDATION_METADATA,

    RequestValidationError,

    validateRequestSchema,
    validateRequestData,

    createRequestValidationMiddleware,
    validateRequest,
    validateBody,
    validateQuery,
    validateParams,
    validateHeaders,

    getValidatedRequest,
    getValidatedBody,
    getValidatedQuery,
    getValidatedParams,
    getValidatedHeaders,
});

export default requestValidationModule;

// =============================================================================
// END OF FILE
// =============================================================================
