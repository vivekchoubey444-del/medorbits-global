'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /next.config.js
 * Version: 7.0.0
 * Project Version: 3.2.3
 * Policy: MO-NEXT-CONFIG-002
 *
 * Runtime:
 *   Node.js >=22.19.0
 *   npm >=10.9.0
 *
 * Framework:
 *   Next.js 16.x
 *
 * Module:
 *   ES Module
 *
 * PURPOSE:
 *   Centralized production-oriented Next.js configuration.
 *
 * FEATURES:
 *   - React strict mode
 *   - Production build optimization
 *   - Global security response headers
 *   - Production-only HSTS
 *   - Restricted remote image optimization
 *   - Image redirect restrictions
 *   - Compression
 *   - Trailing slash normalization
 *   - Optional external API proxy
 *   - Strict API origin validation
 *   - Production browser source map protection
 *   - Optional standalone deployment
 *   - Application metadata validation
 *   - Explicit environment validation
 *
 * SECURITY:
 *   - No embedded credentials.
 *   - No unrestricted remote image domains.
 *   - Production API URLs require HTTPS.
 *   - API URLs cannot contain credentials, paths,
 *     query parameters or fragments.
 *   - Production browser source maps disabled.
 *   - Security headers applied globally.
 *   - HSTS enabled only in production.
 *   - No application secrets exposed through next.config.js env.
 *
 * IMPORTANT:
 *   Configuration is not a replacement for application-level security.
 *   Authentication, authorization, CSRF protection, input validation,
 *   rate limiting and API access control must be implemented separately.
 *
 * ============================================================================
 */

import process from 'node:process';

// ============================================================================
// 01. APPLICATION CONSTANTS
// ============================================================================

const APP_NAME = 'MedOrbits';

const PROJECT_VERSION = '3.2.3';

const NODE_ENV = (
    process.env.NODE_ENV || 'development'
).trim().toLowerCase();

const IS_PRODUCTION = NODE_ENV === 'production';

const IS_DEVELOPMENT = NODE_ENV === 'development';

const IS_TEST = NODE_ENV === 'test';

const APP_VERSION = (
    process.env.npm_package_version ||
    process.env.APP_VERSION ||
    PROJECT_VERSION
).trim();

const NEXT_OUTPUT_MODE = (
    process.env.NEXT_OUTPUT_MODE || 'default'
).trim().toLowerCase();

const API_BASE_URL = (
    process.env.API_INTERNAL_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    ''
).trim();

const SUPPORTED_OUTPUT_MODES = Object.freeze([
    'default',
    'standalone'
]);

const SUPPORTED_NODE_ENVIRONMENTS = Object.freeze([
    'development',
    'production',
    'test'
]);

const IMAGE_HOSTNAMES = Object.freeze([
    'medorbits.in',
    'www.medorbits.in'
]);

const APP_VERSION_PATTERN =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

// ============================================================================
// 02. ENVIRONMENT BOOLEAN CONFIGURATION
// ============================================================================

/**
 * Reads and validates a boolean environment variable.
 *
 * Accepted values:
 *   true
 *   false
 *
 * Values are case-insensitive.
 */
function readBooleanEnvironment(name, defaultValue) {
    const value = process.env[name];

    if (value === undefined || value.trim() === '') {
        return defaultValue;
    }

    const normalized = value.trim().toLowerCase();

    if (normalized === 'true') {
        return true;
    }

    if (normalized === 'false') {
        return false;
    }

    throw new Error(
        `[MedOrbits] ${name} must be either true or false.`
    );
}

const HSTS_INCLUDE_SUBDOMAINS =
    readBooleanEnvironment(
        'HSTS_INCLUDE_SUBDOMAINS',
        false
    );

const HSTS_PRELOAD =
    readBooleanEnvironment(
        'HSTS_PRELOAD',
        false
    );

const API_PROXY_ENABLED =
    readBooleanEnvironment(
        'API_PROXY_ENABLED',
        true
    );

// ============================================================================
// 03. CONFIGURATION VALIDATION
// ============================================================================

/**
 * Validates the project environment.
 */
function validateConfiguration() {
    if (
        !SUPPORTED_NODE_ENVIRONMENTS.includes(NODE_ENV)
    ) {
        throw new Error(
            `[MedOrbits] Unsupported NODE_ENV: ${NODE_ENV}.`
        );
    }

    if (
        !SUPPORTED_OUTPUT_MODES.includes(NEXT_OUTPUT_MODE)
    ) {
        throw new Error(
            '[MedOrbits] Invalid NEXT_OUTPUT_MODE. ' +
            'Supported values: default, standalone.'
        );
    }

    if (!APP_VERSION_PATTERN.test(APP_VERSION)) {
        throw new Error(
            '[MedOrbits] APP_VERSION must follow semantic version syntax.'
        );
    }

    if (
        HSTS_INCLUDE_SUBDOMAINS &&
        !IS_PRODUCTION
    ) {
        throw new Error(
            '[MedOrbits] HSTS_INCLUDE_SUBDOMAINS is production-only.'
        );
    }

    if (
        HSTS_PRELOAD &&
        !IS_PRODUCTION
    ) {
        throw new Error(
            '[MedOrbits] HSTS_PRELOAD is production-only.'
        );
    }

    if (
        HSTS_PRELOAD &&
        !HSTS_INCLUDE_SUBDOMAINS
    ) {
        throw new Error(
            '[MedOrbits] HSTS_PRELOAD requires HSTS_INCLUDE_SUBDOMAINS=true.'
        );
    }
}

// ============================================================================
// 04. API ORIGIN VALIDATION
// ============================================================================

/**
 * Validates and normalizes an API origin.
 *
 * Accepted:
 *   https://api.medorbits.in
 *
 * Rejected:
 *   https://api.medorbits.in/api
 *   https://user:password@api.medorbits.in
 *   https://api.medorbits.in?token=example
 *   https://api.medorbits.in#fragment
 *
 * Production requires HTTPS.
 *
 * The configured API origin is trusted deployment configuration.
 * It must not be populated from untrusted user input.
 */
function validateApiBaseUrl(value) {
    if (!value) {
        return '';
    }

    let parsed;

    try {
        parsed = new URL(value);
    } catch {
        throw new Error(
            '[MedOrbits] API_BASE_URL must be a valid absolute URL.'
        );
    }

    if (
        !['http:', 'https:'].includes(parsed.protocol)
    ) {
        throw new Error(
            '[MedOrbits] API_BASE_URL must use HTTP or HTTPS.'
        );
    }

    if (!parsed.hostname) {
        throw new Error(
            '[MedOrbits] API_BASE_URL must contain a hostname.'
        );
    }

    if (parsed.username || parsed.password) {
        throw new Error(
            '[MedOrbits] API_BASE_URL cannot contain credentials.'
        );
    }

    if (parsed.search || parsed.hash) {
        throw new Error(
            '[MedOrbits] API_BASE_URL cannot contain query parameters or fragments.'
        );
    }

    if (parsed.pathname !== '/') {
        throw new Error(
            '[MedOrbits] API_BASE_URL must contain only the origin.'
        );
    }

    if (IS_PRODUCTION && parsed.protocol !== 'https:') {
        throw new Error(
            '[MedOrbits] Production API_BASE_URL must use HTTPS.'
        );
    }

    if (
        parsed.port &&
        !/^\d+$/.test(parsed.port)
    ) {
        throw new Error(
            '[MedOrbits] API_BASE_URL contains an invalid port.'
        );
    }

    return parsed.origin;
}

// ============================================================================
// 05. INITIAL VALIDATION
// ============================================================================

validateConfiguration();

const API_ORIGIN = validateApiBaseUrl(API_BASE_URL);

const ENABLE_API_PROXY =
    API_PROXY_ENABLED &&
    Boolean(API_ORIGIN);

// ============================================================================
// 06. SECURITY RESPONSE HEADERS
// ============================================================================

const securityHeaders = [
    {
        key: 'X-Content-Type-Options',
        value: 'nosniff'
    },
    {
        key: 'X-Frame-Options',
        value: 'SAMEORIGIN'
    },
    {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin'
    },
    {
        key: 'Permissions-Policy',
        value: [
            'camera=()',
            'microphone=()',
            'geolocation=(self)',
            'payment=(self)',
            'usb=()',
            'accelerometer=()',
            'gyroscope=()',
            'magnetometer=()'
        ].join(', ')
    },
    {
        key: 'X-Permitted-Cross-Domain-Policies',
        value: 'none'
    },
    {
        key: 'X-DNS-Prefetch-Control',
        value: 'off'
    },
    {
        key: 'Origin-Agent-Cluster',
        value: '?1'
    }
];

/**
 * HSTS is applied only in production.
 *
 * Include subdomains and preload must be enabled only after
 * verifying HTTPS availability across the entire domain.
 */
if (IS_PRODUCTION) {
    const hstsDirectives = [
        'max-age=31536000'
    ];

    if (HSTS_INCLUDE_SUBDOMAINS) {
        hstsDirectives.push('includeSubDomains');
    }

    if (HSTS_PRELOAD) {
        hstsDirectives.push('preload');
    }

    securityHeaders.push({
        key: 'Strict-Transport-Security',
        value: hstsDirectives.join('; ')
    });
}

// ============================================================================
// 07. CACHE HEADERS
// ============================================================================

const manifestHeaders = [
    {
        key: 'Content-Type',
        value: 'application/manifest+json; charset=utf-8'
    },
    {
        key: 'Cache-Control',
        value: 'public, max-age=3600'
    },
    {
        key: 'X-Content-Type-Options',
        value: 'nosniff'
    }
];

const serviceWorkerHeaders = [
    {
        key: 'Content-Type',
        value: 'application/javascript; charset=utf-8'
    },
    {
        key: 'Cache-Control',
        value: 'no-cache, no-store, must-revalidate'
    },
    {
        key: 'Pragma',
        value: 'no-cache'
    },
    {
        key: 'Expires',
        value: '0'
    },
    {
        key: 'X-Content-Type-Options',
        value: 'nosniff'
    }
];

// ============================================================================
// 08. IMAGE OPTIMIZATION
// ============================================================================

const imageConfiguration = {
    formats: [
        'image/avif',
        'image/webp'
    ],

    deviceSizes: [
        360,
        414,
        640,
        750,
        828,
        1080,
        1200,
        1920,
        2048
    ],

    imageSizes: [
        16,
        32,
        48,
        64,
        96,
        128,
        256,
        384
    ],

    qualities: [
        75,
        85,
        90
    ],

    minimumCacheTTL: 60,

    dangerouslyAllowSVG: false,

    maximumRedirects: 0,

    remotePatterns: IMAGE_HOSTNAMES.map((hostname) => ({
        protocol: 'https',
        hostname,
        port: '',
        pathname: '/**'
    }))
};

// ============================================================================
// 09. NEXT.JS CONFIGURATION
// ============================================================================

/**
 * Application configuration.
 *
 * Never put credentials, API keys, database URLs, signing keys,
 * session secrets or private tokens in this object.
 */
const nextConfig = {
    // ------------------------------------------------------------------------
    // React
    // ------------------------------------------------------------------------

    reactStrictMode: true,

    // ------------------------------------------------------------------------
    // Application security
    // ------------------------------------------------------------------------

    poweredByHeader: false,

    productionBrowserSourceMaps: false,

    // ------------------------------------------------------------------------
    // Performance
    // ------------------------------------------------------------------------

    compress: true,

    // ------------------------------------------------------------------------
    // URL behavior
    // ------------------------------------------------------------------------

    trailingSlash: false,

    // ------------------------------------------------------------------------
    // Image optimization
    // ------------------------------------------------------------------------

    images: imageConfiguration,

    // ------------------------------------------------------------------------
    // Build behavior
    // ------------------------------------------------------------------------

    typescript: {
        ignoreBuildErrors: false
    },

    eslint: {
        ignoreDuringBuilds: false
    },

    // ------------------------------------------------------------------------
    // Security response headers
    // ------------------------------------------------------------------------

    async headers() {
        return [
            {
                source: '/:path*',
                headers: securityHeaders.map((header) => ({
                    ...header
                }))
            },
            {
                source: '/manifest.json',
                headers: manifestHeaders.map((header) => ({
                    ...header
                }))
            },
            {
                source: '/sw.js',
                headers: serviceWorkerHeaders.map((header) => ({
                    ...header
                }))
            }
        ];
    },

    // ------------------------------------------------------------------------
    // API proxy
    // ------------------------------------------------------------------------

    /**
     * Enable:
     *   API_PROXY_ENABLED=true
     *
     * Configure:
     *   API_INTERNAL_BASE_URL=https://api.medorbits.in
     *
     * Backward-compatible fallback:
     *   NEXT_PUBLIC_API_BASE_URL=https://api.medorbits.in
     *
     * Incoming:
     *   /api/proxy/users
     *
     * Destination:
     *   https://api.medorbits.in/api/users
     *
     * The proxy is disabled if no API origin is configured.
     */
    async rewrites() {
        if (!ENABLE_API_PROXY) {
            return [];
        }

        return [
            {
                source: '/api/proxy/:path*',
                destination: `${API_ORIGIN}/api/:path*`
            }
        ];
    },

    // ------------------------------------------------------------------------
    // Compiler optimization
    // ------------------------------------------------------------------------

    compiler: {
        removeConsole: IS_PRODUCTION
            ? {
                exclude: [
                    'error',
                    'warn'
                ]
            }
            : false
    },

    // ------------------------------------------------------------------------
    // Deployment output
    // ------------------------------------------------------------------------

    ...(NEXT_OUTPUT_MODE === 'standalone'
        ? {
            output: 'standalone'
        }
        : {})
};

// ============================================================================
// 10. CONFIGURATION EXPORT
// ============================================================================

export default nextConfig;

// ============================================================================
// END MEDORBITS NEXT.JS CONFIGURATION
// ============================================================================
