/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /next.config.js
 * Version: 5.1.0
 * Project Version: 3.2.3
 * Policy: MO-NEXT-CONFIG-001
 *
 * Runtime:
 *   Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
 *   npm >=10.9.0
 *
 * Module: ES Module
 *
 * PURPOSE
 *   Centralized Next.js application configuration.
 *
 * FEATURES
 *   - React strict mode
 *   - Production build optimization
 *   - Global security response headers
 *   - Restricted remote image optimization
 *   - Compression
 *   - Trailing slash normalization
 *   - Optional API proxy
 *   - Strict API origin validation
 *   - Production source map protection
 *   - Optional standalone deployment
 *
 * SECURITY
 *   - No embedded credentials.
 *   - No unrestricted remote image domains.
 *   - Production API URLs require HTTPS.
 *   - Production browser source maps disabled.
 *   - Security headers applied globally.
 *
 * ============================================================================
 */

import process from 'node:process';

/** @type {import('next').NextConfig} */

const NODE_ENV = process.env.NODE_ENV || 'development';

const IS_PRODUCTION = NODE_ENV === 'production';

const APP_NAME = 'MedOrbits';

const APP_VERSION =
  process.env.npm_package_version ||
  process.env.APP_VERSION ||
  '3.2.3';

const API_BASE_URL = (
  process.env.API_INTERNAL_BASE_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  ''
).trim();

const NEXT_OUTPUT_MODE = (
  process.env.NEXT_OUTPUT_MODE || 'default'
).trim().toLowerCase();

const HSTS_INCLUDE_SUBDOMAINS =
  process.env.HSTS_INCLUDE_SUBDOMAINS === 'true';

const IMAGE_HOSTNAMES = Object.freeze([
  'medorbits.in',
  'www.medorbits.in',
]);

const APP_VERSION_PATTERN =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Validate and normalize the API origin.
 *
 * Only an origin is accepted.
 * Example:
 *   https://api.medorbits.in
 *
 * Invalid:
 *   https://api.medorbits.in/api
 *   https://user:password@api.medorbits.in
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
      '[MedOrbits] API_BASE_URL must be a valid absolute URL.',
    );
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(
      '[MedOrbits] API_BASE_URL must use HTTP or HTTPS.',
    );
  }

  if (parsed.username || parsed.password) {
    throw new Error(
      '[MedOrbits] API_BASE_URL must not contain credentials.',
    );
  }

  if (parsed.search || parsed.hash) {
    throw new Error(
      '[MedOrbits] API_BASE_URL must not contain query parameters or fragments.',
    );
  }

  if (parsed.pathname !== '/') {
    throw new Error(
      '[MedOrbits] API_BASE_URL must contain only the origin, without a path.',
    );
  }

  if (IS_PRODUCTION && parsed.protocol !== 'https:') {
    throw new Error(
      '[MedOrbits] Production API_BASE_URL must use HTTPS.',
    );
  }

  return parsed.origin;
}

/**
 * Validate centralized application configuration.
 */
function validateConfiguration() {
  if (!['default', 'standalone'].includes(NEXT_OUTPUT_MODE)) {
    throw new Error(
      '[MedOrbits] Invalid NEXT_OUTPUT_MODE. Supported values: default, standalone.',
    );
  }

  if (!APP_VERSION_PATTERN.test(APP_VERSION)) {
    throw new Error(
      '[MedOrbits] Invalid application version. Expected semantic version format.',
    );
  }
}

validateConfiguration();

const API_ORIGIN = validateApiBaseUrl(API_BASE_URL);

/**
 * Global security headers.
 */
const securityHeaders = [
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(self)',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin',
  },
];

/**
 * Production-only HSTS.
 */
if (IS_PRODUCTION) {
  securityHeaders.push({
    key: 'Strict-Transport-Security',
    value: [
      'max-age=31536000',
      ...(HSTS_INCLUDE_SUBDOMAINS
        ? ['includeSubDomains']
        : []),
    ].join('; '),
  });
}

/**
 * Next.js configuration.
 */
const nextConfig = {
  /**
   * Public application metadata.
   *
   * Do not place secrets in this configuration.
   */
  env: {
    NEXT_PUBLIC_APP_NAME: APP_NAME,
    NEXT_PUBLIC_APP_VERSION: APP_VERSION,
  },

  /**
   * React.
   */
  reactStrictMode: true,

  /**
   * Build and runtime behavior.
   */
  productionBrowserSourceMaps: false,

  poweredByHeader: false,

  compress: true,

  /**
   * URL normalization.
   */
  trailingSlash: false,

  /**
   * Image optimization.
   */
  images: {
    formats: [
      'image/avif',
      'image/webp',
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
      2048,
    ],

    imageSizes: [
      16,
      32,
      48,
      64,
      96,
      128,
      256,
      384,
    ],

    minimumCacheTTL: 60,

    dangerouslyAllowSVG: false,

    remotePatterns: IMAGE_HOSTNAMES.map((hostname) => ({
      protocol: 'https',
      hostname,
      port: '',
      pathname: '/**',
    })),
  },

  /**
   * Global response headers.
   */
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders.map((header) => ({
          ...header,
        })),
      },

      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/manifest+json; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600',
          },
        ],
      },

      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
    ];
  },

  /**
   * Redirects.
   */
  async redirects() {
    return [
      {
        source: '/home',
        destination: '/',
        permanent: true,
      },
    ];
  },

  /**
   * Optional API proxy.
   *
   * Environment:
   *   API_INTERNAL_BASE_URL=https://api.medorbits.in
   *
   * Backward-compatible:
   *   NEXT_PUBLIC_API_BASE_URL=https://api.medorbits.in
   *
   * API_BASE_URL must contain only the API origin.
   *
   * Request:
   *   /api/proxy/users
   *
   * Destination:
   *   https://api.medorbits.in/api/users
   */
  async rewrites() {
    if (!API_ORIGIN) {
      return [];
    }

    return [
      {
        source: '/api/proxy/:path*',
        destination: `${API_ORIGIN}/api/:path*`,
      },
    ];
  },

  /**
   * Compiler optimizations.
   */
  compiler: {
    removeConsole: IS_PRODUCTION
      ? {
          exclude: [
            'error',
            'warn',
          ],
        }
      : false,
  },

  /**
   * Deployment output.
   */
  ...(NEXT_OUTPUT_MODE === 'standalone'
    ? {
        output: 'standalone',
      }
    : {}),

  /**
   * Package import optimization.
   *
   * Verify package compatibility with the installed Next.js version.
   */
  experimental: {
    optimizePackageImports: [
      'lucide-react',
    ],
  },
};

export default nextConfig;
